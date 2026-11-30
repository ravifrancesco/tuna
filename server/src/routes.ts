import { Readable } from 'node:stream';
import type { FastifyInstance } from 'fastify';
import type { DeviceCommand, Me, ServerInfo, StatsPeriod, TogetherControl, Track, WaitingSong } from '@tuna/shared';
import * as lidarr from './clients/lidarr';
import { config } from './config';
import { SETUP_CODE, connections, has, saveConnections, type ConnectionsPatch } from './connections';
import { t } from './lib/i18n';
import { HttpError } from './lib/upstream';
import { authOf, mediaSessionOf, requireAdmin, requireUser, setCookie, signIn, signOut, sessionOf, COOKIE, type Session } from './sessions';
import * as getting from './services/getting';
import { home, homeChanged, likesChanged } from './services/home';
import { shareLink } from './services/share';
import { addedDates, forgetAdded, noteAdded } from './services/added';
import { importedSongs, LIKED, orderLiked, waitingIn } from './services/imported';
import { addPerson, changePerson, people, removePerson } from './services/household';
import * as library from './services/library';
import { setPlaylistCover } from './services/playlistCovers';
import { deleteAlbumFiles, storage } from './services/storage';
import { log, logClock } from './lib/log';
import { listeningHistory, listeningStats, yearInReview } from './services/listens';
import { importSpotify } from './services/spotify';
import { getMany, missedAlbums, saveStocking, stillToAsk, stocking, stopAsking } from './services/stocking';
import { checkStaged, coverAlbum, coverSong, discard, importStaged, squarePicture, wrongSong, lookAgain, lookingAgainLeft, musicFolder, stopLookingAgain, stopThese, songItems, songsMoving, songStates, songsNotFound, songsWaiting, stage, stopSongs, takeCover, wantSongs, withTracks, type ImportRequest } from './services/songs';
import { arrived, discoverySettings, freshComing, saveDiscovery, topUpRadio } from './services/discovery';
import * as together from './services/together';
import * as devices from './services/devices';
import { openLine } from './lib/sse';
import { lyrics } from './services/lyrics';
import { autoplay, blends, dailyMixes, mixTracks } from './services/mixes';
import { art, countPlay, cover, stream } from './services/playback';
import { listenbrainzOf, prefsOf, savePrefs } from './services/prefs';
import { searchLibrary, searchWorld } from './services/search';
import { nightWaves, saveNightWaves } from './services/nightWaves';
import { waveOf } from './services/waveform';
import { albumWhole, albumWithWhole, artistDetail, worldAlbum, worldArtist } from './services/world';

const me = (s: Session): Me => ({ id: s.userId, username: s.username, name: s.name, admin: s.admin, mediaKey: s.mediaKey, prefs: prefsOf(s.username) });

/** Each song not here yet with where it's at, if it was asked for on its own. */
function withStates<T extends { artist: string; title: string }>(waiting: T[]): T[] {
  const state = songStates();
  return waiting.map((w) => ({ ...w, get: state(w) }));
}

export async function apiRoutes(app: FastifyInstance) {
  // The apps check an address with this before keeping it.
  app.get('/health', async () => ({ ok: true, name: 'tuna', version: config.version }));

  app.get('/server', async (): Promise<ServerInfo> => ({
    version: config.version,
    ready: has.navidrome(),
    services: { navidrome: has.navidrome(), lidarr: has.lidarr(), slskd: has.slskd(), lastfm: has.lastfm(), music: Boolean(await musicFolder()) },
  }));

  // ---- First run: where Navidrome (and Lidarr) are, with the code from the server's log ----------
  app.post<{ Body: ConnectionsPatch & { code?: string } }>('/setup', async (req) => {
    if (has.navidrome()) throw new HttpError(409, t('Tuna is already set up. Admins can change this in Settings.'));
    if (String(req.body?.code ?? '').trim() !== SETUP_CODE) throw new HttpError(403, t("That setup code isn't right"));
    const { code: _code, ...patch } = req.body;
    return saveConnections(patch);
  });

  // ---- Signing in -------------------------------------------------------------------------------
  app.post<{ Body: { username?: string; password?: string } }>('/login', async (req, reply) => {
    const s = await signIn(req.body?.username ?? '', req.body?.password ?? '');
    setCookie(reply, s);
    // The apps keep the session id themselves (Bearer), as their players can't share the cookie.
    return { me: me(s), session: s.id };
  });

  app.post('/logout', async (req, reply) => {
    const s = sessionOf(req);
    if (s) signOut(s);
    reply.clearCookie(COOKIE, { path: '/' });
    return { ok: true };
  });

  app.get('/me', async (req) => me(requireUser(req)));

  app.put<{ Body: { quality?: Me['prefs']['quality']; listenbrainzToken?: string; lastfmUser?: string } }>('/me/prefs', async (req) => {
    const s = requireUser(req);
    const prefs = await savePrefs(s.username, req.body ?? {});
    homeChanged(s.username);
    return prefs;
  });

  app.get<{ Querystring: { period?: StatsPeriod } }>('/me/stats', async (req) => {
    const s = requireUser(req);
    const period = (['week', 'month', 'year', 'all'] as const).find((p) => p === req.query.period) ?? 'month';
    const stats = listeningStats(s.username, period);
    const liked = await library.liked(authOf(s)).catch(() => undefined);
    const ids = new Set(liked?.tracks.map((tr) => tr.id));
    for (const tr of stats.topSongs) tr.liked = ids.has(tr.id);
    return stats;
  });
  // The apps play downloaded songs from the device: the page says when one has been played.
  app.get<{ Querystring: { year?: string } }>('/me/year', async (req) => yearInReview(requireUser(req).username, Number(req.query.year) || new Date().getFullYear()));
  app.post<{ Body: { id?: string } }>('/me/played', async (req) => {
    const s = requireUser(req);
    if (req.body?.id) await countPlay(s, String(req.body.id), 'device');
    return { ok: true };
  });
  app.get<{ Querystring: { offset?: string; size?: string } }>('/me/history', async (req) => {
    const s = requireUser(req);
    return listeningHistory(s.username, Math.max(0, Number(req.query.offset) || 0), Math.min(200, Math.max(1, Number(req.query.size) || 50)));
  });

  // Spotify's data download (or Exportify's CSV files), sent as they are.
  app.addContentTypeParser('application/octet-stream', { parseAs: 'buffer', bodyLimit: 500 * 1024 * 1024 }, (_req, body, done) => done(null, body));
  app.post<{ Querystring: { name?: string }; Body: Buffer }>('/me/import/spotify', async (req) => {
    const s = requireUser(req);
    if (!Buffer.isBuffer(req.body)) throw new HttpError(400, t("There's nothing from Spotify in that file"));
    const brought = await importSpotify(authOf(s), s.username, req.query.name ?? '', req.body);
    likesChanged(s.username);
    return brought;
  });

  // ---- The library -----------------------------------------------------------------------------
  app.get('/home', async (req) => {
    const s = requireUser(req);
    return home(authOf(s), s.name, listenbrainzOf(s.username).user);
  });

  app.get<{ Querystring: { sort?: library.AlbumSort; offset?: string; size?: string } }>('/albums', async (req) => {
    const s = requireUser(req);
    const sort = req.query.sort ?? 'alphabeticalByName';
    return library.albums(authOf(s), sort, Math.min(500, Number(req.query.size) || 60), Number(req.query.offset) || 0);
  });

  app.get<{ Params: { id: string } }>('/album/:id', async (req) => albumWithWhole(authOf(requireUser(req)), req.params.id));
  // The rest of it (its songs that aren't here, to Get), a moment after: Lidarr or MusicBrainz may take a while.
  app.get<{ Params: { id: string } }>('/album/:id/whole', async (req) => albumWhole(authOf(requireUser(req)), req.params.id));
  app.get('/artists', async (req) => library.artists(authOf(requireUser(req))));
  app.get<{ Params: { id: string } }>('/artist/:id', async (req) => artistDetail(authOf(requireUser(req)), req.params.id));
  app.get<{ Params: { id: string } }>('/song/:id', async (req) => library.song(authOf(requireUser(req)), req.params.id));

  app.get('/playlists', async (req) => library.playlists(authOf(requireUser(req))));
  app.get<{ Params: { id: string } }>('/playlist/:id', async (req) => {
    const s = requireUser(req);
    const p = await library.playlist(authOf(s), req.params.id);
    // When each song went in: added here, else Spotify's date (the importer's own playlists).
    const ours = addedDates(p.id);
    const theirs = importedSongs(p.mine ? s.username : (p.owner ?? ''), p.id);
    return { ...p, added: p.tracks.map((tr) => ours[tr.id] ?? theirs.get(tr.id) ?? null), waiting: withStates(waitingIn(s.username, p.id, p.tracks)) };
  });
  app.post<{ Body: { name?: string; tracks?: string[] } }>('/playlists', async (req) => {
    const name = req.body?.name?.trim();
    if (!name) throw new HttpError(400, t('Give the playlist a name'));
    const s = requireUser(req);
    const made = await library.createPlaylist(authOf(s), name, req.body.tracks ?? []);
    noteAdded(made.id, req.body.tracks ?? []);
    homeChanged(s.username);
    return made;
  });
  app.put<{ Params: { id: string }; Body: { name?: string; add?: string[]; remove?: number[]; order?: string[] } }>('/playlist/:id', async (req) => {
    const s = requireUser(req);
    const p = await library.updatePlaylist(authOf(s), req.params.id, req.body ?? {});
    noteAdded(req.params.id, req.body?.add ?? []);
    homeChanged(s.username);
    return p;
  });
  app.delete<{ Params: { id: string } }>('/playlist/:id', async (req) => {
    const s = requireUser(req);
    await library.deletePlaylist(authOf(s), req.params.id);
    forgetAdded(req.params.id);
    homeChanged(s.username);
    return { ok: true };
  });

  app.get('/liked', async (req) => {
    const s = requireUser(req);
    const { starred, ...l } = await library.liked(authOf(s));
    const tracks = orderLiked(s.username, l.tracks);
    // When each was liked: Spotify's date for likes brought over (unknown in its library file), else when it was liked here.
    const imported = importedSongs(s.username, LIKED);
    const added = tracks.map((tr) => (imported.has(tr.id) ? (imported.get(tr.id) ?? null) : (starred[tr.id] ?? null)));
    return { ...l, tracks, added, waiting: withStates(waitingIn(s.username, LIKED, tracks)) };
  });
  app.post<{ Body: { kind: 'track' | 'album' | 'artist'; id: string; on: boolean } }>('/like', async (req) => {
    const { kind, id, on } = req.body ?? ({} as never);
    if (!['track', 'album', 'artist'].includes(kind) || !id) throw new HttpError(400, 'kind and id');
    const s = requireUser(req);
    await library.like(authOf(s), kind, id, Boolean(on));
    likesChanged(s.username);
    return { ok: true };
  });

  app.get<{ Querystring: { q?: string } }>('/search', async (req) => searchLibrary(authOf(requireUser(req)), req.query.q ?? ''));
  app.get<{ Querystring: { q?: string } }>('/search/world', async (req) => searchWorld(authOf(requireUser(req)), req.query.q ?? ''));

  app.get('/mixes', async (req) => {
    const s = requireUser(req);
    return [...(await dailyMixes(authOf(s))), ...blends(s.username, s.name)];
  });
  app.get('/mix/fresh/waiting', async (req): Promise<WaitingSong[]> => withStates(freshComing(requireUser(req).username)));
  app.get<{ Params: { id: string } }>('/mix/:id', async (req) => {
    const s = requireUser(req);
    return mixTracks(authOf(s), req.params.id, listenbrainzOf(s.username).user);
  });

  app.get<{ Params: { id: string } }>('/lyrics/:id', async (req) => (await lyrics(authOf(requireUser(req)), req.params.id)) ?? { synced: false, lines: [], source: 'library' });

  // ---- Music and covers (cookie, or the media key for the apps' players) -------------------------
  app.get('/stream/:id', stream);
  app.get('/cover/:id', cover);
  app.get('/art', art);
  app.get<{ Params: { id: string } }>('/wave/:id', async (req, reply) => {
    const s = mediaSessionOf(req);
    if (!s) throw new HttpError(401, t('Please sign in'));
    const wave = await waveOf(authOf(s), req.params.id);
    if (!wave) return reply.code(404).send({ error: t('Not found') });
    // Kept by the browser for an hour: a waveform can be measured again (VERSION in services/waveform.ts).
    reply.header('cache-control', 'private, max-age=3600');
    return wave;
  });

  // ---- Beyond the library ------------------------------------------------------------------------
  app.get<{ Params: { mbid: string } }>('/world/artist/:mbid', async (req) => worldArtist(authOf(requireUser(req)), req.params.mbid));
  app.get<{ Params: { mbid: string } }>('/world/album/:mbid', async (req) => worldAlbum(authOf(requireUser(req)), req.params.mbid));
  app.post<{ Body: { mbid: string; artistMbid?: string; title?: string; artist?: string } }>('/get', async (req) => {
    const s = requireUser(req);
    const b = req.body ?? ({} as never);
    if (!b.mbid) throw new HttpError(400, 'mbid');
    return getting.get(s, { mbid: b.mbid, artistMbid: b.artistMbid, title: b.title ?? '', artist: b.artist ?? '' });
  });
  app.get('/getting', async (req) => {
    const s = requireUser(req);
    return getting.list(s.username, await withTracks(authOf(s), songItems()));
  });
  // Only what's moving, small: what every Get button on screen looks at every few seconds.
  app.get('/get/states', async (req) => (requireUser(req), { songs: songsMoving(), albums: await getting.albumsMoving() }));
  app.post('/getting/opened', async (req) => {
    const s = requireUser(req);
    getting.opened(s.username);
    return getting.list(s.username, songItems());
  });
  app.post<{ Body: { albums?: Array<{ artist: string; album: string; isrc?: string }> } }>('/get/many', async (req) => ({ asked: getMany(requireUser(req), req.body?.albums ?? []) }));
  app.get('/get/missed', async (req) => (requireUser(req), missedAlbums()));
  // Everything people asked for that couldn't be found, looked for again (Settings).
  app.get('/get/again', async (req) => (requireAdmin(req), { songs: songsNotFound().length, albums: missedAlbums().length, looking: lookingAgainLeft() }));
  app.post('/get/again/stop', async (req) => ({ stopped: stopLookingAgain(requireAdmin(req).name) }));
  // A playlist's or an album's songs, its button pressed again while they're on their way: the ones not started yet.
  app.post<{ Body: { songs?: Array<{ artist: string; title: string }> } }>('/get/songs/stop', async (req) => ({ stopped: stopThese(requireUser(req).name, (req.body?.songs ?? []).filter((x) => x.artist && x.title)) }));
  app.post('/get/again', async (req) => {
    const s = requireAdmin(req);
    const missed = missedAlbums().map((m) => ({ artist: m.artist, album: m.album, isrc: m.isrc }));
    return { songs: has.slskd() && has.lidarr() ? lookAgain(s.name) : 0, albums: missed.length && has.lidarr() ? getMany(s, missed) : 0 };
  });
  // New songs: the weekly ones for each person (an admin sets how many), and a radio's.
  app.get('/discovery', async (req) => (requireUser(req), discoverySettings()));
  app.put<{ Body: { perWeek?: number } }>('/discovery', async (req) => saveDiscovery(requireAdmin(req), Number(req.body?.perWeek) || 0));
  // A song's radio: its new songs that are here, keeping a handful more on the way (`heard`: how many it has played).
  app.get<{ Querystring: { seed?: string; heard?: string } }>('/radio/new', async (req) => {
    const s = requireUser(req);
    if (!req.query.seed) return [];
    topUpRadio(s.username, req.query.seed, Number(req.query.heard) || 0);
    return arrived(s.username, { radio: req.query.seed });
  });
  // Autoplay: what's playing ran out; songs like its last ones, none already in the queue.
  app.post<{ Body: { seeds?: string[]; have?: string[] } }>('/autoplay', async (req) => autoplay(authOf(requireUser(req)), req.body?.seeds ?? [], new Set(req.body?.have ?? [])));
  app.get('/get/waiting', async (req) => {
    const s = requireUser(req);
    const albums = stillToAsk(s);
    return { count: albums.count + songsWaiting(), mine: albums.mine + songsWaiting(s.name), albums: albums.count, songs: songsWaiting() };
  });
  app.post('/get/stop', async (req) => {
    const s = requireUser(req);
    return { stopped: stopAsking(s) + stopSongs(s.admin ? undefined : s.name) };
  });
  // Single songs (a playlist's missing songs, Get all): through slskd, filed by Lidarr; without slskd, their albums.
  app.post<{ Body: { songs?: Array<{ artist: string; title: string; album?: string; isrc?: string }> } }>('/get/songs', async (req) => {
    const s = requireUser(req);
    const list = (req.body?.songs ?? []).filter((x) => x.artist && x.title).slice(0, 5000);
    if (has.slskd() && has.lidarr()) return { asked: wantSongs(s.name, list), songs: true };
    const albums = [...new Map(list.filter((x) => x.album).map((x) => [`${x.artist}|${x.album}`.toLowerCase(), { artist: x.artist, album: x.album!, isrc: x.isrc }])).values()];
    return { asked: getMany(s, albums), songs: false };
  });

  // Files people have themselves, each as it is (a cover first, if they have one): into the library.
  app.addContentTypeParser('application/x-tuna-file', (_req, payload, done) => done(null, payload));
  const sent = (body: unknown) => (Buffer.isBuffer(body) ? Readable.from([body]) : (body as Readable));
  // A cover for an album that has none.
  app.post<{ Params: { id: string } }>('/album/:id/cover', async (req) => {
    const s = requireUser(req);
    if (!req.body) throw new HttpError(400, 'the picture');
    await coverAlbum(authOf(s), s.name, req.params.id, sent(req.body));
    return { ok: true };
  });
  // Storage, for admins: the disk, the biggest albums, the ones nobody plays; an album's files can go.
  app.get('/admin/storage', async (req) => (requireAdmin(req), storage()));
  app.delete<{ Params: { id: string } }>('/admin/storage/album/:id', async (req) => deleteAlbumFiles(requireAdmin(req).name, Number(req.params.id)));
  // What the apps' tunnel did away from home (out of sight, back, woken or started afresh): debug lines (LOG_LEVEL=debug).
  app.post<{ Body: { device?: string; lines?: Array<{ at?: number; text?: string }> } }>('/apps/log', async (req) => {
    const s = requireUser(req);
    const device = ({ ios: 'iPhone', android: 'Android', mac: 'Mac', windows: 'Windows' } as Record<string, string>)[String(req.body?.device)] ?? 'app';
    for (const l of (req.body?.lines ?? []).slice(0, 100)) {
      const text = String(l.text ?? '').replace(/\s+/g, ' ').slice(0, 300);
      if (text) log.debug('apps', `${s.name}'s ${device}, ${logClock(Number(l.at) || Date.now())}: ${text}`);
    }
    return { ok: true };
  });
  // The wrong song: another copy, in its place.
  app.get<{ Params: { id: string } }>('/song/:id/share', async (req) => shareLink(authOf(requireUser(req)), req.params.id));
  app.post<{ Params: { id: string } }>('/song/:id/wrong', async (req) => {
    const s = requireUser(req);
    await wrongSong(authOf(s), s.name, req.params.id);
    return { ok: true };
  });
  // A song's own picture; a playlist's (its owner's).
  app.post<{ Params: { id: string } }>('/song/:id/cover', async (req) => {
    const s = requireUser(req);
    if (!req.body) throw new HttpError(400, 'the picture');
    await coverSong(authOf(s), s.name, req.params.id, sent(req.body));
    return { ok: true };
  });
  app.post<{ Params: { id: string } }>('/playlist/:id/cover', async (req) => {
    const s = requireUser(req);
    if (!req.body) throw new HttpError(400, 'the picture');
    const p = await library.playlist(authOf(s), req.params.id);
    if (!p.mine) throw new HttpError(403, t('Only its owner can change it'));
    const picture = await squarePicture(sent(req.body));
    try {
      await setPlaylistCover(p.id, picture.file);
    } finally {
      await picture.done();
    }
    homeChanged(s.username);
    log.info('covers', `${s.name} gave the playlist "${p.name}" a picture`);
    return { ok: true };
  });
  app.post<{ Querystring: { batch?: string } }>('/get/files/cover', async (req) => {
    requireUser(req);
    if (!req.query.batch || !req.body) throw new HttpError(400, 'batch and the picture');
    await takeCover(req.query.batch, sent(req.body));
    return { ok: true };
  });
  // Each file as it comes (kept aside, with what it seems to be), then put in as the person named them.
  app.post<{ Querystring: { batch?: string; name?: string; path?: string } }>('/get/files', async (req) => {
    const s = requireUser(req);
    const { batch, name, path } = req.query;
    if (!batch || !name || !req.body) throw new HttpError(400, 'batch, name and the file');
    return stage(s.name, batch, name, path, sent(req.body));
  });
  app.post<{ Body: Parameters<typeof checkStaged>[1] }>('/get/files/check', async (req) => checkStaged(requireUser(req).name, req.body ?? {}));
  app.post<{ Body: ImportRequest }>('/get/files/import', async (req) => {
    const s = requireUser(req);
    if (!req.body?.batch) throw new HttpError(400, 'batch');
    return { files: await importStaged(s.name, req.body) };
  });
  app.delete<{ Querystring: { batch?: string } }>('/get/files', async (req) => {
    const s = requireUser(req);
    if (req.query.batch) await discard(s.name, req.query.batch);
    return { ok: true };
  });

  // ---- Devices (as Spotify Connect) ----------------------------------------------------------------
  // The live line: EventSource can't send the app's Bearer token, so the media key works too.
  app.get<{ Querystring: { device?: string; name?: string; kind?: string } }>('/devices/events', async (req, reply) => {
    const s = mediaSessionOf(req);
    if (!s) throw new HttpError(401, t('Please sign in'));
    const id = String(req.query.device ?? '').slice(0, 64);
    if (!id) throw new HttpError(400, 'device');
    const kind = (['phone', 'tablet', 'computer', 'tv', 'browser'] as const).find((k) => k === req.query.kind) ?? 'browser';
    devices.openDevice(s, id, String(req.query.name ?? '').slice(0, 40) || 'Tuna', kind, openLine(reply));
  });
  app.get('/me/last', async (req) => devices.lastPlayed(requireUser(req).username));
  // The phone apps' player, out of sight: by the songs' key, as it plays them.
  app.post<{ Body: { id?: string; index?: number; position?: number; playing?: boolean } }>('/me/where', async (req) => {
    const s = mediaSessionOf(req);
    if (!s) throw new HttpError(401, t('Please sign in'));
    const b = req.body ?? {};
    devices.whereNow(s.username, { id: String(b.id ?? ''), index: b.index === undefined ? undefined : Number(b.index), position: Number(b.position ?? 0), playing: Boolean(b.playing) });
    return { ok: true };
  });
  app.post<{ Body: { device?: string; playing?: boolean; index?: number; position?: number; queue?: Track[]; source?: unknown } }>('/devices/state', async (req) => {
    const b = req.body ?? {};
    if (b.device) devices.report(requireUser(req), b.device, { playing: Boolean(b.playing), index: Number(b.index ?? -1), position: Number(b.position ?? 0), queue: b.queue, source: b.source });
    return { ok: true };
  });
  app.post<{ Body: { to?: string; command?: DeviceCommand } }>('/devices/command', async (req) => {
    if (req.body?.to && req.body.command) devices.command(requireUser(req), req.body.to, req.body.command);
    return { ok: true };
  });
  app.post<{ Body: { to?: string } }>('/devices/transfer', async (req) => ({ ok: req.body?.to ? devices.transfer(requireUser(req), req.body.to) : false }));

  // ---- Play together -----------------------------------------------------------------------------
  app.get('/together', async (req) => {
    requireUser(req);
    return together.listRooms();
  });
  app.post<{ Body: { queue?: Track[]; index?: number; position?: number; playing?: boolean; title?: string } }>('/together', async (req) => together.createRoom(requireUser(req), req.body ?? {}));
  app.get<{ Params: { id: string } }>('/together/:id', async (req) => {
    requireUser(req);
    return together.getRoom(req.params.id);
  });
  // The live line: EventSource can't send the app's Bearer token, so the media key works too.
  app.get<{ Params: { id: string }; Querystring: { client?: string } }>('/together/:id/events', async (req, reply) => {
    const s = mediaSessionOf(req);
    if (!s) throw new HttpError(401, t('Please sign in'));
    const client = String(req.query.client ?? '').slice(0, 64);
    if (!client) throw new HttpError(400, 'client');
    together.getRoom(req.params.id);
    together.openStream(s, req.params.id, client, openLine(reply));
  });
  app.post<{ Params: { id: string }; Body: TogetherControl }>('/together/:id/control', async (req) => together.control(requireUser(req), req.params.id, req.body));
  app.post<{ Params: { id: string }; Body: { clientId?: string } }>('/together/:id/leave', async (req) => {
    together.leave(requireUser(req), req.params.id, String(req.body?.clientId ?? ''));
    return { ok: true };
  });
  app.delete<{ Params: { id: string } }>('/together/:id', async (req) => {
    together.endForEveryone(requireUser(req), req.params.id);
    return { ok: true };
  });

  // ---- Admins ------------------------------------------------------------------------------------
  app.get('/connections', async (req) => {
    requireAdmin(req);
    const c = connections();
    const folder = has.lidarr() ? (await lidarr.rootFolders().catch(() => []))[0]?.path : undefined;
    return { ...c, lidarr: { ...c.lidarr, folder, reachable: Boolean(await musicFolder()) } };
  });
  app.put<{ Body: ConnectionsPatch }>('/connections', async (req) => {
    requireAdmin(req);
    return saveConnections(req.body ?? {});
  });

  app.get('/stocking', async (req) => {
    requireAdmin(req);
    return stocking();
  });
  app.put<{ Body: { perWeek?: number } }>('/stocking', async (req) => saveStocking(requireAdmin(req), Number(req.body?.perWeek ?? 0)));
  app.get('/waves', async (req) => {
    requireAdmin(req);
    return nightWaves();
  });
  app.put<{ Body: { enabled?: boolean; from?: string; until?: string } }>('/waves', async (req) => {
    const s = requireAdmin(req);
    return saveNightWaves(req.body ?? {}, s.name);
  });

  app.get('/household', async (req) => people(requireAdmin(req)));
  app.post<{ Body: { username: string; name?: string; password: string; admin?: boolean } }>('/household', async (req) => addPerson(requireAdmin(req), req.body));
  app.put<{ Params: { id: string }; Body: { name?: string; password?: string; admin?: boolean } }>('/household/:id', async (req) =>
    changePerson(requireAdmin(req), req.params.id, req.body ?? {}),
  );
  app.delete<{ Params: { id: string } }>('/household/:id', async (req) => {
    await removePerson(requireAdmin(req), req.params.id);
    return { ok: true };
  });
}
