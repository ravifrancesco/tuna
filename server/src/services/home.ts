import type { Home, Row, WorldAlbum } from '@tuna/shared';
import type { SubsonicAuth } from '../clients/navidrome';
import { coverArtFor, lbRecommendations } from '../clients/public';
import { config } from '../config';
import { settle } from '../lib/async';
import { MINUTE, TTLCache } from '../lib/cache';
import { t, tn } from '../lib/i18n';
import { keptAnswers } from '../lib/kept';
import { log } from '../lib/log';
import { stateOf } from './getting';
import { albums, artists as allArtists, findAlbum, libraryIndex, liked, playlists } from './library';
import { newSongsOn } from './discovery';
import { blends, dailyMixes, freshCatch, notPlayedYet } from './mixes';
import { topYears } from './listens';

/** Home: where you left off, your mixes, what's new, and what to discover (the web shows the first mix big). */

/** "Good evening, Sam": the first name is enough. */
function greeting(name: string): string {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: config.timeZone }).format(new Date()));
  const first = name.trim().split(/\s+/)[0];
  if (hour >= 5 && hour < 12) return first ? t('Good morning, {name}', { name: first }) : t('Good morning');
  if (hour >= 12 && hour < 18) return first ? t('Good afternoon, {name}', { name: first }) : t('Good afternoon');
  return first ? t('Good evening, {name}', { name: first }) : t('Good evening');
}

const quiet = (what: string) => (err: unknown) => log.debug('home', `${what}: ${String(err)}`);

// Each person's Home, kept on disk so it opens at once (even after a restart): built again in the
// background once it's a minute old or something of theirs changed. The page asks again while it is.
const homes = keptAnswers<Home>('home', () => MINUTE);

/** Something of someone's changed (a play, a playlist): their Home is built again on its next visit. */
export const homeChanged = (username: string) => homes.outdate(username);

// How many songs someone likes and the first few covers, without fetching every liked song for each build.
const likedKept = new TTLCache<{ count: number; covers: string[] }>(200);
const likedSummary = (auth: SubsonicAuth) =>
  likedKept.wrap(auth.username, 10 * MINUTE, async () => {
    const l = await liked(auth);
    return { count: l.tracks.length, covers: l.tracks.slice(0, 4).map((x) => x.cover).filter((c): c is string => Boolean(c)) };
  });

/** Someone liked or unliked something. */
export function likesChanged(username: string) {
  likedKept.delete(username);
  homeChanged(username);
}

export async function home(auth: SubsonicAuth, name: string, listenbrainzUser?: string): Promise<Home> {
  const kept = await homes(auth.username, () => buildHome(auth, name, listenbrainzUser));
  // Worked out on each visit: the greeting, and where each suggested album has got to.
  return {
    ...kept,
    greeting: greeting(name),
    rows: kept.rows.map((r) => (r.kind === 'world' ? { ...r, items: r.items.map((a) => ({ ...a, get: stateOf(a.mbid) })) } : r)),
    ...(homes.looking(auth.username) ? { stale: true } : {}),
  };
}

async function buildHome(auth: SubsonicAuth, name: string, listenbrainzUser?: string): Promise<Home> {
  const [recent, newest, frequent, random, mine, mixes, likes] = await Promise.all([
    settle(albums(auth, 'recent', 16), [], quiet('recent')),
    settle(albums(auth, 'newest', 20), [], quiet('newest')),
    settle(albums(auth, 'frequent', 20), [], quiet('frequent')),
    settle(albums(auth, 'random', 16), [], quiet('random')),
    settle(playlists(auth), [], quiet('playlists')),
    settle(dailyMixes(auth), [], quiet('mixes')),
    settle(likedSummary(auth), { count: 0, covers: [] }, quiet('liked')),
  ]);

  const rows: Row[] = [];
  if (recent.length) rows.push({ id: 'recent', title: t('Recently played'), kind: 'albums', items: recent });
  // Liked songs leads it (the page adds it), so it's there even without playlists.
  rows.push({ id: 'playlists', title: t('Your playlists'), kind: 'playlists', items: mine.filter((p) => !p.top) });
  const madeForYou = [...mixes];
  const coversOf = (tracks: { cover?: string }[]) => [...new Set(tracks.map((x) => x.cover).filter((c): c is string => Boolean(c)))].slice(0, 4);
  const fresh = await settle(freshCatch(auth, listenbrainzUser), [], quiet('fresh catch'));
  if (newSongsOn()) {
    // Fresh catch is the week's new songs (the big card while there are some); what's here but not played yet is its own mix.
    const unplayed = await settle(notPlayedYet(auth, listenbrainzUser), [], quiet('not played yet'));
    if (unplayed.length >= 8) madeForYou.splice(1, 0, { id: 'unplayed', title: t('Not played yet'), subtitle: t('Here, and new to you'), covers: coversOf(unplayed) });
    if (fresh.length) madeForYou.unshift({ id: 'fresh', title: t('Fresh catch'), subtitle: tn(fresh.length, '{n} new song for you', '{n} new songs for you'), covers: coversOf(fresh) });
  } else if (fresh.length >= 8) madeForYou.splice(1, 0, { id: 'fresh', title: t('Fresh catch'), subtitle: t('New to you, every Monday'), covers: coversOf(fresh) });
  if (likes.count >= 10) madeForYou.push({ id: 'liked', title: t('Liked songs mix'), subtitle: t('The songs you love, shuffled'), covers: likes.covers });
  if (madeForYou.length) rows.push({ id: 'mixes', title: t('Made for you'), kind: 'mixes', items: madeForYou });
  // Each year's top songs: Spotify's own list where it made one (brought over), else Tuna's from the plays.
  const spotifyTop = new Map(mine.filter((p) => p.top).map((p) => [p.top!, p]));
  const years = [...new Set([...spotifyTop.keys(), ...topYears(auth.username)])].sort((a, b) => b - a);
  if (years.length)
    rows.push({
      id: 'top',
      title: t('Your top songs'),
      kind: 'mixes',
      items: years.map((year) => {
        const p = spotifyTop.get(year);
        return { id: `top-${year}`, title: t('Top songs {year}', { year: String(year) }), subtitle: p ? t('From Spotify') : t('Your most played'), covers: [], top: year, playlistId: p?.id };
      }),
    });
  const together = blends(auth.username, name);
  if (together.length) rows.push({ id: 'blends', title: t('Blends'), kind: 'mixes', items: together });
  if (newest.length) rows.push({ id: 'newest', title: t('New in the library'), kind: 'albums', items: newest });

  if (listenbrainzUser) {
    const discover = await settle(discoverAlbums(auth, listenbrainzUser), [], quiet('discover'));
    if (discover.length) rows.push({ id: 'discover', title: t('Discover'), kind: 'world', items: discover });
  }
  if (frequent.length) rows.push({ id: 'frequent', title: t('On repeat'), kind: 'albums', items: frequent });

  const top = new Map<string, { id: string; name: string; cover?: string }>();
  for (const a of frequent) if (a.artistId && !top.has(a.artistId)) top.set(a.artistId, { id: a.artistId, name: a.artist, cover: `ar-${a.artistId}` });
  if (top.size < 4) {
    const everyone = await settle(allArtists(auth), [], quiet('artists'));
    for (const a of everyone.sort(() => Math.random() - 0.5).slice(0, 12)) if (!top.has(a.id)) top.set(a.id, a);
  }
  if (top.size) rows.push({ id: 'artists', title: t('Your artists'), kind: 'artists', items: [...top.values()].slice(0, 16) });
  if (random.length) rows.push({ id: 'random', title: t('Something different'), kind: 'albums', items: random });

  return { greeting: greeting(name), rows, liked: likes.count };
}

/** Albums ListenBrainz suggests that aren't here yet, with Get. */
async function discoverAlbums(auth: SubsonicAuth, user: string): Promise<WorldAlbum[]> {
  const recs = await lbRecommendations(user);
  const idx = await libraryIndex(auth);
  const seen = new Set<string>();
  const out: WorldAlbum[] = [];
  for (const r of recs) {
    if (!r.releaseGroupMbid || seen.has(r.releaseGroupMbid)) continue;
    seen.add(r.releaseGroupMbid);
    const albumId = findAlbum(idx, r.releaseGroupMbid, r.artist, r.release ?? '');
    if (albumId) continue;
    out.push({
      mbid: r.releaseGroupMbid,
      title: r.release ?? r.title,
      artist: r.artist,
      artistMbid: r.artistMbid,
      cover: coverArtFor(r.releaseGroupMbid),
      get: stateOf(r.releaseGroupMbid),
    });
    if (out.length >= 16) break;
  }
  return out;
}
