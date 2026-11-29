import type { AlbumDetail, AlbumWhole, ArtistDetail, Track, WaitingSong, WorldAlbum, WorldAlbumDetail, WorldArtist, WorldArtistDetail } from '@tuna/shared';
import { subsonic, type ArtistID3, type Child, type SubsonicAuth } from '../clients/navidrome';
import { coverArtFor, lastfmSimilar, lastfmTopTracks, mbArtist, mbArtistAlbums, mbReleaseGroup, mbReleases, mbSearchArtists, type LfmSimilar, type MbRelease, type MbReleaseGroup } from '../clients/public';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config';
import { writeJson } from '../lib/storage';
import { settle } from '../lib/async';
import { freshen, stateOf } from './getting';
import { albumsTunaGot, cleanTitle, lidarrAlbumNamed, songState, songStates, withTracks } from './songs';
import { album as libraryAlbum, findAlbum, findArtist, libraryIndex, norm, toAlbum, toArtist, toTrack, type LibraryIndex } from './library';
import { alike, cleanAlbum, indexOf, matcher } from './matching';
import { keptAnswers } from '../lib/kept';
import { resolve } from './stocking';
import { isMbid } from '../clients/lidarr';

/** Music beyond the library: MusicBrainz says what exists, Lidarr gets it. */

const TYPE: Record<string, WorldAlbum['type']> = { Album: 'Album', Single: 'Single', EP: 'EP' };

export function toWorldAlbum(g: MbReleaseGroup, idx: LibraryIndex): WorldAlbum {
  const credit = g['artist-credit']?.[0];
  const artist = credit?.name ?? credit?.artist.name ?? '';
  const albumId = findAlbum(idx, g.id, artist, g.title);
  return {
    mbid: g.id,
    title: g.title,
    artist,
    artistMbid: credit?.artist.id,
    year: Number(g['first-release-date']?.slice(0, 4)) || undefined,
    cover: coverArtFor(g.id),
    type: TYPE[g['primary-type'] ?? ''] ?? 'Other',
    albumId,
    get: albumId ? { state: 'ready', albumId } : stateOf(g.id),
  };
}

const newestFirst = (a: WorldAlbum, b: WorldAlbum) => (b.year ?? 0) - (a.year ?? 0);
const typeOrder: Record<string, number> = { Album: 0, EP: 1, Single: 2, Other: 3 };

export async function worldArtist(auth: SubsonicAuth, mbid: string): Promise<WorldArtistDetail> {
  await freshen();
  const [a, groups, idx] = await Promise.all([mbArtist(mbid), mbArtistAlbums(mbid), libraryIndex(auth)]);
  const albums = groups
    .map((g) => toWorldAlbum({ ...g, 'artist-credit': g['artist-credit'] ?? [{ name: a.name, artist: { id: mbid, name: a.name } }] }, idx))
    .sort((x, y) => typeOrder[x.type ?? 'Other'] - typeOrder[y.type ?? 'Other'] || newestFirst(x, y));
  return { mbid, name: a.name, disambiguation: a.disambiguation || undefined, artistId: findArtist(idx, mbid, a.name), albums };
}

/** An artist in the library, with what else they made and who's like them. */
/** What MusicBrainz and Last.fm say of an artist (kept a day; ten minutes if they didn't answer). */
type Outside = { mbid?: string; groups: MbReleaseGroup[]; similar: LfmSimilar[]; popular: string[]; failed?: boolean };
const outside = keptAnswers<Outside>('artists', (o) => (o.failed ? 10 * 60_000 : 86_400_000));

async function lookOutside(name: string, known?: string): Promise<Outside> {
  let failed = false;
  const note = () => ((failed = true), undefined);
  let mbid = known;
  if (!mbid) {
    const found = await mbSearchArtists(`artist:"${name}"`).catch(() => (note(), []));
    mbid = found.find((x) => norm(x.name) === norm(name) && (x.score ?? 0) >= 90)?.id;
  }
  const [groups, similar, popular] = await Promise.all([
    mbid ? mbArtistAlbums(mbid).catch(() => (note(), [] as MbReleaseGroup[])) : Promise.resolve([] as MbReleaseGroup[]),
    lastfmSimilar(name, mbid).catch(() => (note(), [] as LfmSimilar[])),
    lastfmTopTracks(name).catch(() => (note(), [] as string[])),
  ]);
  return { mbid, groups, similar, popular, failed: failed || undefined };
}

export async function artistDetail(auth: SubsonicAuth, id: string): Promise<ArtistDetail> {
  const r = await subsonic<{ artist: ArtistID3 }>(auth, 'getArtist', { id });
  const artist = r.artist;
  const albums = (artist.album ?? []).map(toAlbum).sort((x, y) => (y.year ?? 0) - (x.year ?? 0));

  const [info, top, idx, theirs] = await Promise.all([
    settle(
      subsonic<{ artistInfo2?: { biography?: string; musicBrainzId?: string; similarArtist?: ArtistID3[] } }>(auth, 'getArtistInfo2', { id, count: 12 }),
      {},
    ),
    settle(subsonic<{ topSongs?: { song?: Child[] } }>(auth, 'getTopSongs', { artist: artist.name, count: 10 }), {}),
    libraryIndex(auth),
    // Their own songs here (not the whole library): to find the popular ones among.
    settle(subsonic<{ searchResult3?: { song?: Child[] } }>(auth, 'search3', { query: artist.name, songCount: 500, albumCount: 0, artistCount: 0 }), {}),
  ]);
  const known = artist.musicBrainzId || info.artistInfo2?.musicBrainzId || undefined;
  const out = await outside(`${norm(artist.name)}|${known ?? ''}`, () => lookOutside(artist.name, known)).catch(() => ({ groups: [], similar: [], popular: [] }) as Outside);
  const popular = out.popular;
  const index = indexOf(theirs.searchResult3?.song ?? []);
  const bio = info.artistInfo2?.biography?.replace(/<a [^>]*>.*?<\/a>\.?/gi, '').replace(/<[^>]+>/g, '').trim() || undefined;
  let topTracks: Track[] = (top.topSongs?.song ?? []).map(toTrack);
  // Their most played songs everywhere (Last.fm), in its order: the ones here to play, the others to Get.
  const topWaiting: WaitingSong[] = [];
  if (popular.length) {
    const find = matcher(index);
    const state = songStates();
    const here: Track[] = [];
    for (const title of popular) {
      const hit = find({ artist: artist.name, title });
      if (hit && !here.some((t) => t.id === hit.id)) here.push(toTrack(hit));
      else if (!hit) topWaiting.push({ title, artist: artist.name, after: here.length - 1, get: state({ artist: artist.name, title }) });
    }
    topTracks = here;
  }
  if (!topTracks.length && !topWaiting.length) topTracks = await mostPlayed(auth, albums.slice(0, 6).map((a) => a.id));

  // What else they made: MusicBrainz, minus what's here already.
  const mbid = out.mbid;
  let elsewhere: WorldAlbum[] = [];
  if (mbid) {
    await freshen();
    elsewhere = out.groups
      .map((g) => toWorldAlbum({ ...g, 'artist-credit': g['artist-credit'] ?? [{ name: artist.name, artist: { id: mbid!, name: artist.name } }] }, idx))
      .filter((w) => !w.albumId && !albums.some((a) => norm(a.name) === norm(w.title)))
      .sort((x, y) => typeOrder[x.type ?? 'Other'] - typeOrder[y.type ?? 'Other'] || newestFirst(x, y));
  }

  const similar = (info.artistInfo2?.similarArtist ?? []).map(toArtist);
  const lfm = out.similar;
  const similarElsewhere: WorldArtist[] = lfm
    .filter((s) => s.mbid && !findArtist(idx, s.mbid, s.name))
    .slice(0, 12)
    .map((s) => ({ mbid: s.mbid!, name: s.name }));
  for (const s of lfm) {
    const inLibrary = findArtist(idx, s.mbid, s.name);
    if (inLibrary && !similar.some((x) => x.id === inLibrary) && inLibrary !== id) similar.push({ id: inLibrary, name: s.name, cover: `ar-${inLibrary}` });
  }

  return { ...toArtist(artist), mbid, bio, top: topTracks.slice(0, 10), topWaiting, albums, elsewhere, similar: similar.slice(0, 12), similarElsewhere };
}

async function mostPlayed(auth: SubsonicAuth, albumIds: string[]): Promise<Track[]> {
  const lists = await Promise.all(albumIds.map((id) => settle(subsonic<{ album: { song?: Child[] } }>(auth, 'getAlbum', { id }), { album: {} })));
  return lists
    .flatMap((l) => l.album.song ?? [])
    .map(toTrack)
    .sort((a, b) => (b.plays ?? 0) - (a.plays ?? 0))
    .slice(0, 10);
}

/** The world for an artist in the library (by name), for search and Discover. */
export const worldArtistFromName = (idx: LibraryIndex, name: string, mbid: string): WorldArtist => ({ mbid, name, artistId: findArtist(idx, mbid, name) });

/** An album that isn't in the library: its songs from its earliest official release (the original). */
/** The first official release of an album that has its songs listed (MusicBrainz lists several editions). */
function firstRelease(releases: MbRelease[]) {
  const withSongs = releases.filter((r) => r.media?.some((m) => m.tracks?.length));
  const official = withSongs.filter((r) => !r.status || /official/i.test(r.status));
  return (official.length ? official : withSongs).sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'))[0];
}

export async function worldAlbum(auth: SubsonicAuth, mbid: string): Promise<WorldAlbumDetail> {
  await freshen();
  const [group, releases, idx] = await Promise.all([mbReleaseGroup(mbid), settle(mbReleases(mbid), []), libraryIndex(auth)]);
  const release = firstRelease(releases);
  const album = toWorldAlbum(group, idx);
  const tracks = (release?.media ?? []).flatMap((m) =>
    (m.tracks ?? []).map((tr) => {
      const title = tr.title || tr.recording?.title || '';
      return { title, duration: tr.length ? Math.round(tr.length / 1000) : undefined, get: songState({ artist: album.artist, title }) };
    }),
  );
  return { ...album, tracks: await withTracks(auth, tracks.map((x) => ({ ...x, artist: album.artist }))) };
}

// ---- The rest of an album in the library ------------------------------------------------------------

type Whole = { kind?: AlbumWhole['kind']; tracks: Array<{ title: string; number?: number; disc?: number }> };
const KINDS: Record<string, AlbumWhole['kind']> = { album: 'Album', ep: 'EP', single: 'Single' };

/**
 * Albums' songs as Lidarr or MusicBrainz list them, kept on disk (they rarely change; what's missing
 * is worked out from them at once each time): the first look-up is slow on a Raspberry Pi, after it
 * the page opens whole. Looked up again in the background once a day old (an hour, if not found).
 */
const WHOLES = () => path.join(config.dataDir, 'cache', 'wholes.json');
let kept: Record<string, { at: number; whole: Whole | null }> | undefined;
const keptWholes = () => {
  if (!kept) {
    try {
      kept = JSON.parse(fs.readFileSync(WHOLES(), 'utf8')) as typeof kept;
    } catch {
      kept = {};
    }
  }
  return kept!;
};
let saving: NodeJS.Timeout | undefined;
const saveWholes = () =>
  void (saving ??= setTimeout(() => {
    saving = undefined;
    try {
      writeJson(WHOLES(), keptWholes());
    } catch {
      /* a cache only */
    }
  }, 2000));
const wholeKey = (artist: string, title: string) => `${norm(artist)}|${norm(cleanAlbum(title))}`;
const refreshing = new Map<string, Promise<Whole | undefined>>();

async function wholeKept(artist: string, title: string): Promise<Whole | undefined> {
  const key = wholeKey(artist, title);
  const hit = keptWholes()[key];
  const look = () => {
    let p = refreshing.get(key);
    if (!p) {
      p = wholeOf(artist, title)
        .then((whole) => {
          keptWholes()[key] = { at: Date.now(), whole: whole ?? null };
          saveWholes();
          return whole;
        })
        .finally(() => refreshing.delete(key));
      refreshing.set(key, p);
    }
    return p;
  };
  if (!hit) return look();
  if (Date.now() - hit.at > (hit.whole ? 86_400_000 : 3_600_000)) void look().catch(() => undefined);
  return hit.whole ?? undefined;
}

/** The albums of songs Tuna got one by one (partly here, most of them), looked up ahead, one at a time. */
async function warmWholes() {
  for (const a of albumsTunaGot()) {
    if (keptWholes()[wholeKey(a.artist, a.album)]) continue;
    await wholeKept(a.artist, a.album).catch(() => undefined);
    await new Promise((r) => setTimeout(r, 2000));
  }
}
setTimeout(() => void warmWholes(), 60_000);
setInterval(() => void warmWholes(), 3_600_000);

/** All an album's songs, where they're known: Lidarr's edition (from whichever source it knows it), else MusicBrainz's. */
async function wholeOf(artist: string, title: string): Promise<Whole | undefined> {
  const lidarr = await lidarrAlbumNamed(artist, title).catch(() => undefined);
  if (lidarr?.tracks.length) {
    const tracks = [...lidarr.tracks].sort((a, b) => (a.mediumNumber ?? 1) - (b.mediumNumber ?? 1) || (a.absoluteTrackNumber ?? 0) - (b.absoluteTrackNumber ?? 0));
    return { kind: KINDS[(lidarr.type ?? '').toLowerCase()] ?? 'Other', tracks: tracks.map((t) => ({ title: t.title, number: t.absoluteTrackNumber, disc: t.mediumNumber })) };
  }
  const found = await resolve(artist, title).catch(() => undefined);
  if (!found || !isMbid(found.mbid)) return;
  const [group, releases] = await Promise.all([mbReleaseGroup(found.mbid).catch(() => undefined), settle(mbReleases(found.mbid), [])]);
  const release = firstRelease(releases);
  if (!release) return;
  return {
    kind: KINDS[(group?.['primary-type'] ?? '').toLowerCase()] ?? 'Other',
    tracks: (release.media ?? []).flatMap((m, d) => (m.tracks ?? []).map((t, i) => ({ title: t.title || t.recording?.title || '', number: i + 1, disc: d + 1 }))),
  };
}

/**
 * An album in the library as it really is: its kind (not guessed from how many of its songs are
 * here), and its songs that aren't here, each where it belongs among the ones that are, to Get.
 */
export async function albumWhole(auth: SubsonicAuth, id: string): Promise<AlbumWhole> {
  const a = await libraryAlbum(auth, id);
  const whole = await wholeKept(a.artist, a.name).catch(() => undefined);
  return whole ? wholeFrom(a, whole) : { missing: [] };
}

/** The album with its kind and missing songs, when they're kept already (the album page's one answer). */
export async function albumWithWhole(auth: SubsonicAuth, id: string): Promise<AlbumDetail> {
  const a = await libraryAlbum(auth, id);
  const hit = keptWholes()[wholeKey(a.artist, a.name)];
  if (!hit) return a;
  if (Date.now() - hit.at > (hit.whole ? 86_400_000 : 3_600_000)) void wholeKept(a.artist, a.name).catch(() => undefined);
  return { ...a, whole: hit.whole ? wholeFrom(a, hit.whole) : { missing: [] } };
}

function wholeFrom(a: AlbumDetail, whole: Whole): AlbumWhole {
  const same = (x: string, y: string) => norm(cleanTitle(x)) === norm(cleanTitle(y)) || alike(cleanTitle(x), cleanTitle(y));
  const place = (disc: number | undefined, n: number | undefined) => (disc ?? 1) * 1000 + (n ?? 999);
  const state = songStates();
  const missing: WaitingSong[] = [];
  for (const w of whole.tracks) {
    if (!w.title || a.tracks.some((t) => same(t.title, w.title) || (w.number && t.track === w.number && (t.disc ?? 1) === (w.disc ?? 1)))) continue;
    // After the last song here that comes before it on the album.
    let after = -1;
    a.tracks.forEach((t, i) => t.track && place(t.disc, t.track) < place(w.disc, w.number) && (after = i));
    missing.push({ title: w.title, artist: a.artist, album: a.name, after, track: w.number, get: state({ artist: a.artist, title: w.title }) });
  }
  return { kind: whole.kind, missing };
}
