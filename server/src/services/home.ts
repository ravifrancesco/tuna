import type { Home, NetItem, Row, WorldAlbum } from '@tuna/shared';
import type { SubsonicAuth } from '../clients/navidrome';
import { coverArtFor, lbRecommendations } from '../clients/public';
import { config } from '../config';
import { settle } from '../lib/async';
import { MINUTE, TTLCache } from '../lib/cache';
import { t, tn } from '../lib/i18n';
import { keptAnswers } from '../lib/kept';
import { log } from '../lib/log';
import { stateOf } from './getting';
import { album, albums, findAlbum, libraryIndex, liked, playlists } from './library';
import { playedFromLately } from './devices';
import { newSongsOn } from './discovery';
import { blends, dailyMixes, freshCatch, notPlayedYet } from './mixes';
import { artistTime, topYears } from './listens';

/** Home: today's catch (the mixes), what someone comes back to, what's new, their artists, their years, and something different. */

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
const homes = keptAnswers<Home>('home-v2', () => MINUTE);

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
  const [newest, random, mine, mixes, likes] = await Promise.all([
    settle(albums(auth, 'newest', 8), [], quiet('newest')),
    settle(albums(auth, 'random', 6), [], quiet('random')),
    settle(playlists(auth), [], quiet('playlists')),
    settle(dailyMixes(auth), [], quiet('mixes')),
    settle(likedSummary(auth), { count: 0, covers: [] }, quiet('liked')),
  ]);

  const rows: Row[] = [];
  // Today's catch: every mix made for someone, the week's Fresh catch first, Blends last.
  const madeForYou = [...mixes];
  const coversOf = (tracks: { cover?: string }[]) => [...new Set(tracks.map((x) => x.cover).filter((c): c is string => Boolean(c)))].slice(0, 4);
  const fresh = await settle(freshCatch(auth, listenbrainzUser), [], quiet('fresh catch'));
  if (newSongsOn()) {
    const unplayed = await settle(notPlayedYet(auth, listenbrainzUser), [], quiet('not played yet'));
    if (unplayed.length >= 8) madeForYou.splice(1, 0, { id: 'unplayed', title: t('Not played yet'), subtitle: t('Here, and new to you'), covers: coversOf(unplayed) });
    if (fresh.length) madeForYou.unshift({ id: 'fresh', title: t('Fresh catch'), subtitle: tn(fresh.length, '{n} new song for you', '{n} new songs for you'), covers: coversOf(fresh) });
  } else if (fresh.length >= 8) madeForYou.splice(1, 0, { id: 'fresh', title: t('Fresh catch'), subtitle: t('New to you, every Monday'), covers: coversOf(fresh) });
  if (likes.count >= 10) madeForYou.push({ id: 'liked', title: t('Liked songs mix'), subtitle: t('The songs you love, shuffled'), covers: likes.covers });
  madeForYou.push(...blends(auth.username, name));
  if (madeForYou.length) rows.push({ id: 'catch', title: t("Today's catch"), kind: 'mixes', items: madeForYou });

  // In your net: Liked songs, then what someone played from lately, each with one fact.
  const net: NetItem[] = [];
  if (likes.count) net.push({ kind: 'liked', id: '', title: t('Liked songs'), subtitle: tn(likes.count, '{n} song', '{n} songs'), download: 'liked' });
  for (const from of playedFromLately(auth.username)) {
    if (net.length >= 5) break;
    if (from.kind === 'playlist') {
      const p = mine.find((x) => x.id === from.id);
      if (p) net.push({ kind: 'playlist', id: p.id, title: p.name, subtitle: p.mine ? tn(p.songCount, '{n} song', '{n} songs') : t('By {name}', { name: p.owner ?? '' }), cover: p.cover, top: p.top, download: `playlist:${p.id}` });
    } else if (from.kind === 'album') {
      const a = await settle(album(auth, from.id), undefined);
      if (a) net.push({ kind: 'album', id: a.id, title: a.name, subtitle: a.artist, cover: a.cover, download: `album:${a.id}` });
    } else if (from.kind === 'mix') {
      const m = madeForYou.find((x) => x.id === from.id);
      const top = /^top-(\d{4})$/.exec(from.id);
      if (m) net.push({ kind: 'mix', id: m.id, title: m.title, subtitle: m.subtitle ?? '', covers: m.covers, download: KEPT_MIXES.has(m.id) ? `mix:${m.id}` : undefined });
      else if (top) net.push({ kind: 'mix', id: from.id, title: from.title, subtitle: t('Your most played'), covers: [], top: Number(top[1]), download: `mix:${from.id}` });
    }
  }
  if (net.length) rows.push({ id: 'net', title: t('In your net'), kind: 'net', items: net });

  if (newest.length) rows.push({ id: 'newest', title: t('New in the library'), kind: 'albums', items: newest });
  if (listenbrainzUser) {
    const discover = await settle(discoverAlbums(auth, listenbrainzUser), [], quiet('discover'));
    if (discover.length) rows.push({ id: 'discover', title: t('Discover'), kind: 'world', items: discover });
  }

  // The reef: the artists listened to most this month, by time.
  const reef = artistTime(auth.username);
  if (reef.length >= 3) rows.push({ id: 'reef', title: t('The reef'), kind: 'reef', items: reef });

  // Each year's top songs: Spotify's own list where it made one (brought over), else Tuna's from the plays.
  const spotifyTop = new Map(mine.filter((p) => p.top).map((p) => [p.top!, p]));
  const years = [...new Set([...spotifyTop.keys(), ...topYears(auth.username)])].sort((a, b) => b - a);
  if (years.length)
    rows.push({
      id: 'top',
      title: t('Your years'),
      kind: 'mixes',
      items: years.map((year) => {
        const p = spotifyTop.get(year);
        return { id: `top-${year}`, title: t('Top songs {year}', { year: String(year) }), subtitle: p ? t('From Spotify') : t('Your most played'), covers: [], top: year, playlistId: p?.id };
      }),
    });
  if (random.length) rows.push({ id: 'random', title: t('Something different'), kind: 'albums', items: random });

  return { greeting: greeting(name), rows, liked: likes.count };
}

/** Mixes that stay the same for a while (a week, a year): the ones that can be downloaded. */
export const KEPT_MIXES = new Set(['fresh', 'unplayed']);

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
