import type { SearchResult, WorldAlbum, WorldArtist } from '@tuna/shared';
import { subsonic, type AlbumID3, type ArtistID3, type Child, type SubsonicAuth } from '../clients/navidrome';
import * as lidarr from '../clients/lidarr';
import { isMusic, lastfmTopTracks, mbArtistReleases, mbArtistSongs, mbFindSongs, mbSearchAlbums, mbSearchArtists, type MbArtist, type MbRecording, type MbReleaseGroup } from '../clients/public';
import { has } from '../connections';
import { settle } from '../lib/async';
import { t } from '../lib/i18n';
import { log } from '../lib/log';
import { HttpError } from '../lib/upstream';
import { findArtist, libraryIndex, norm, playlists, toAlbum, toArtist, toTrack, type LibraryIndex } from './library';
import { freshen } from './getting';
import { matcher, songIndex } from './matching';
import { songState, withTracks } from './songs';
import { toWorldAlbum, toWorldAlbums } from './world';

/** Search: the library first (fast), then everything else that exists (MusicBrainz) in a second call. */

export async function searchLibrary(auth: SubsonicAuth, q: string): Promise<Omit<SearchResult, 'world'>> {
  const query = q.trim();
  if (!query) return { tracks: [], albums: [], artists: [], playlists: [] };
  const [r, lists] = await Promise.all([
    subsonic<{ searchResult3?: { song?: Child[]; album?: AlbumID3[]; artist?: ArtistID3[] } }>(auth, 'search3', {
      query,
      songCount: 20,
      albumCount: 12,
      artistCount: 8,
    }),
    settle(playlists(auth), []),
  ]);
  const s = r.searchResult3 ?? {};
  const n = norm(query);
  return {
    tracks: (s.song ?? []).map(toTrack),
    albums: (s.album ?? []).map(toAlbum),
    artists: (s.artist ?? []).map(toArtist),
    playlists: lists.filter((p) => norm(p.name).includes(n)).slice(0, 6),
  };
}

// Why a search failed, in the log once every few minutes per service rather than every keystroke.
const warned = new Map<string, number>();
function failed(service: string, err: unknown): undefined {
  if (Date.now() - (warned.get(service) ?? 0) > 5 * 60_000) {
    warned.set(service, Date.now());
    log.warn('search', `Couldn't search ${service}`, err);
  }
  return undefined;
}

const names = (types: lidarr.LFoundAlbum['secondaryTypes']) => (types ?? []).map((x) => (typeof x === 'string' ? x : (x.name ?? ''))).filter(Boolean);

/** Lidarr's search: what Get can fetch, and no MusicBrainz rate limit. In MusicBrainz's shapes. */
async function viaLidarr(query: string): Promise<[MbArtist[], MbReleaseGroup[]]> {
  const [artists, albums] = await Promise.all([lidarr.findArtists(query), lidarr.findAlbums(query)]);
  return [
    artists.map((a) => ({ id: a.foreignArtistId, name: a.artistName, disambiguation: a.disambiguation, score: 100 })),
    albums.map((a) => ({
      id: a.foreignAlbumId,
      title: a.title,
      'primary-type': a.albumType,
      'secondary-types': names(a.secondaryTypes),
      'first-release-date': a.releaseDate,
      'artist-credit': a.artist ? [{ name: a.artist.artistName, artist: { id: a.artist.foreignArtistId, name: a.artist.artistName } }] : [],
      score: 100,
    })),
  ];
}

async function viaMusicBrainz(query: string): Promise<[MbArtist[], MbReleaseGroup[], boolean]> {
  const escaped = query.replace(/([+\-&|!(){}[\]^"~*?:\\/])/g, '\\$1');
  const [artists, groups] = await Promise.all([
    mbSearchArtists(escaped).catch((err) => failed('MusicBrainz', err)),
    mbSearchAlbums(escaped).catch((err) => failed('MusicBrainz', err)),
  ]);
  if (!artists && !groups) throw new HttpError(502, t("Couldn't search all music right now"));
  return [artists ?? [], groups ?? [], !artists || !groups];
}

/** Artists and albums, and whether some of it couldn't be asked (MusicBrainz was busy). */
async function find(query: string): Promise<[MbArtist[], MbReleaseGroup[], boolean]> {
  if (has.lidarr()) {
    try {
      return [...(await viaLidarr(query)), false];
    } catch (err) {
      failed('Lidarr', err);
    }
  }
  return viaMusicBrainz(query);
}

/** The artist a search names ("de andre": Fabrizio De André): by their whole name, else one in the library, else the first with all its words. */
function namedArtist(query: string, artists: MbArtist[], idx: LibraryIndex): (MbArtist & { meant: boolean }) | undefined {
  const n = norm(query);
  if (!n) return undefined;
  const named = artists
    .filter((a) => (a.score ?? 0) >= 60 && n.split(' ').every((w) => norm(a.name).split(' ').includes(w)))
    // Surely who's meant: in the library, or the first found and called exactly that.
    .map((a) => ({ ...a, meant: Boolean(findArtist(idx, a.id, a.name)) || (a.id === artists[0].id && norm(a.name) === n) }));
  return named.find((a) => norm(a.name) === n) ?? named.find((a) => a.meant) ?? named[0];
}

/**
 * What they released and their songs (the most played ones, with Last.fm). When MusicBrainz is slow or
 * busy, nothing yet and `true`: it's kept as it arrives, for the next ask.
 */
async function theirs(artist: MbArtist): Promise<[MbReleaseGroup[], MbRecording[], boolean]> {
  let late = false;
  const soon = <T>(p: Promise<T[]>) =>
    Promise.race([p.catch((err) => failed('MusicBrainz', err)), new Promise<undefined>((r) => setTimeout(() => r(undefined), 5000))]).then((x) => x ?? ((late = true), [] as T[]));
  const popular = async (): Promise<MbRecording[]> => {
    const titles = await settle(lastfmTopTracks(artist.name), []);
    // Not their demos and remixes first.
    if (!titles.length) return mbArtistSongs(artist.id).then((all) => [...all].sort((a, b) => Number(/[([]/.test(a.title)) - Number(/[([]/.test(b.title))));
    return titles.map((title) => ({ id: '', title, score: 100, 'artist-credit': [{ name: artist.name, artist: { id: artist.id, name: artist.name } }] }));
  };
  const [releases, songs] = await Promise.all([soon(mbArtistReleases(artist.id)), soon(popular())]);
  return [releases, songs, late];
}

/** The artist's own first when they're surely who's meant; else one of theirs, one by title, and so on. */
const blend = <T>(own: T[], byTitle: T[], ownFirst: boolean): T[] =>
  ownFirst ? [...own, ...byTitle] : Array.from({ length: Math.max(own.length, byTitle.length) }, (_, i) => [own[i], byTitle[i]]).flat().filter((x) => x !== undefined);

export async function searchWorld(auth: SubsonicAuth, q: string): Promise<SearchResult['world']> {
  const query = q.trim();
  if (query.length < 2) return { artists: [], albums: [], songs: [] };
  await freshen();
  const [[artists, groups, partly], idx, recordings, here] = await Promise.all([
    find(query),
    libraryIndex(auth),
    settle(mbFindSongs(query.replace(/([+\-&|!(){}[\]^"~*?:\\/])/g, '\\$1')), [], (err) => failed('MusicBrainz', err)),
    songIndex(auth).then(matcher),
  ]);
  const artist = namedArtist(query, artists.filter((a) => lidarr.isMbid(a.id)), idx);
  const [releases, theirSongs, late] = artist ? await theirs(artist) : [[], [], false];
  // Songs that aren't here, to get one by one: the best match of each, once.
  const seen = new Set<string>();
  const songs = blend(theirSongs, recordings.filter((r) => (r.score ?? 0) >= 70), Boolean(artist?.meant))
    .filter((r) => r['artist-credit']?.length)
    .flatMap((r) => {
      const artist = r['artist-credit']!.map((c) => c.name).join(', ');
      const album = r.releases?.find((x) => x['release-group']?.['primary-type'] === 'Album' && !x['release-group']?.['secondary-types']?.length)?.title ?? r.releases?.[0]?.title;
      const k = `${norm(artist)}|${norm(r.title)}`;
      if (seen.has(k) || here({ artist, title: r.title, album })) return [];
      seen.add(k);
      return [{ title: r.title, artist, album, after: -1, get: songState({ artist, title: r.title }) }];
    })
    .slice(0, 10);
  const worldArtists: WorldArtist[] = artists
    .filter((a) => (a.score ?? 0) >= 60)
    .slice(0, 6)
    .map((a) => ({ mbid: a.id, name: a.name, disambiguation: a.disambiguation || undefined, artistId: findArtist(idx, a.id, a.name) }));
  const byTitle = groups
    .filter((g) => (g.score ?? 0) >= 60 && isMusic(g))
    .slice(0, 10)
    .map((g) => toWorldAlbum(g, idx));
  // Their singles are on their page.
  const own = artist ? toWorldAlbums(releases, { mbid: artist.id, name: artist.name }, idx).filter((a) => a.type !== 'Single') : [];
  const albums: WorldAlbum[] = [...new Map(blend(own, byTitle, Boolean(artist?.meant)).map((a) => [a.mbid, a])).values()].slice(0, 40);
  return { artists: worldArtists, albums, songs: await withTracks(auth, songs), looking: partly || late || undefined };
}
