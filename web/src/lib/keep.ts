import { dehydrate, hydrate, type DehydratedState, type Query, type QueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { isApp } from './native';
import { playerState } from './player';

/**
 * In the apps only (a browser keeps nothing of Tuna's):
 * the pages as they were last time, kept on this device for the person signed in: Tuna opens on them
 * at once (Home, the library, playlists, the albums and artists seen lately) and brings them up to
 * date as the server answers. Gone when they sign out; another person signing in starts afresh.
 *
 * Each page is kept on its own in the browser's database: a big Liked songs and a few imported
 * playlists are more than the few megabytes plain storage allows (then nothing was kept), and writing
 * them all again at every change kept phones busy. It's read as Tuna starts, ready when pages draw.
 */

const DB = 'tuna';
const STORE = 'pages';
const WHO = 'tuna.pages.who';
/** Kept whole. */
const LISTS = new Set(['home', 'playlists', 'mixes', 'liked', 'artists', 'albums', 'playlist']);
/** Kept for the ones seen most recently. */
const PAGES = new Set(['album', 'album-whole', 'artist', 'mix', 'lyrics']);
const RECENT = 80;

type Kept = { who: string; at: number; query: DehydratedState['queries'][number] };

const kind = (q: Query) => String(q.queryKey[0]);

function open(): Promise<IDBDatabase> {
  return new Promise((done, fail) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => done(req.result);
    req.onerror = () => fail(req.error);
  });
}
let db: Promise<IDBDatabase> | undefined;
const base = () => (db ??= open().catch((err: unknown) => ((db = undefined), Promise.reject(err))));

async function all(): Promise<Kept[]> {
  const d = await base();
  return new Promise((done) => {
    const req = d.transaction(STORE).objectStore(STORE).getAll();
    req.onsuccess = () => done(req.result as Kept[]);
    req.onerror = () => done([]);
  });
}
async function write(change: (store: IDBObjectStore) => void) {
  const d = await base();
  await new Promise<void>((done) => {
    const tx = d.transaction(STORE, 'readwrite');
    change(tx.objectStore(STORE));
    tx.oncomplete = tx.onerror = tx.onabort = () => done();
  });
}

// Read as soon as Tuna starts, for whoever was signed in last: by the time they're known, it's here.
let early: Promise<Kept[]> | undefined;
try {
  localStorage.removeItem('tuna.pages'); // where earlier versions kept them (browsers too)
  if (isApp && localStorage.getItem(WHO)) early = all().catch(() => []);
} catch {
  /* storage blocked */
}

let stop: (() => void) | undefined;

/** Opens on what this person saw last time, and keeps what they see from now on. */
export function keepPages(client: QueryClient, username: string) {
  stop?.();
  if (!isApp) return;
  let who: string | null = null;
  try {
    who = localStorage.getItem(WHO);
    localStorage.setItem(WHO, username);
  } catch {
    /* blocked */
  }
  if (who === username) {
    void (early ?? all())
      .then((kept) => {
        const queries = kept.filter((k) => k.who === username).map((k) => k.query);
        // Only over what's older: a page the server answered meanwhile stays as it is.
        if (queries.length) hydrate(client, { mutations: [], queries });
      })
      .catch(() => undefined);
  } else void write((s) => s.clear()).catch(() => undefined);
  early = undefined;

  const due = new Map<string, Query>();
  let timer: number | undefined;
  const save = () => {
    timer = undefined;
    const now = new Set(due.values());
    due.clear();
    const state = dehydrate(client, { shouldDehydrateQuery: (q) => now.has(q) && q.state.status === 'success' });
    void write((s) => {
      for (const query of state.queries) s.put({ who: username, at: query.state.dataUpdatedAt, query } satisfies Kept, query.queryHash);
    })
      .then(prune)
      .catch(() => undefined);
  };
  const unsubscribe = client.getQueryCache().subscribe((e) => {
    if (e.type !== 'updated' || e.action.type !== 'success') return;
    if (!LISTS.has(kind(e.query)) && !PAGES.has(kind(e.query))) return;
    due.set(e.query.queryHash, e.query);
    timer ??= window.setTimeout(save, 1500);
  });
  const cool = warmUp(client);
  stop = () => {
    unsubscribe();
    cool();
    window.clearTimeout(timer);
  };
}

/** Only the most recent of the albums, artists and mixes seen are kept. */
let pruned = 0;
async function prune() {
  if (Date.now() - pruned < 60_000) return;
  pruned = Date.now();
  const old = (await all())
    .filter((k) => PAGES.has(String(k.query.queryKey[0])))
    .sort((a, b) => b.at - a.at)
    .slice(RECENT);
  if (old.length) await write((s) => old.forEach((k) => s.delete(k.query.queryHash)));
}

/**
 * In quiet moments, the person's playlists and Liked songs are fetched ahead, one at a time, so they
 * open at once even the first time. Never while a song is starting or waiting for more of itself,
 * nor while Tuna is out of sight.
 */
function warmUp(client: QueryClient): () => void {
  let timer: number | undefined;
  let gone = false;
  const fresh = (key: unknown[], ms: number) => Date.now() - (client.getQueryState(key)?.dataUpdatedAt ?? 0) < ms;
  const jobs: Array<() => Promise<unknown>> = [];
  const fill = async () => {
    const lists = await client.fetchQuery({ queryKey: ['playlists'], queryFn: api.playlists, staleTime: 10 * 60_000 });
    if (!fresh(['liked'], 30 * 60_000)) jobs.push(() => client.prefetchQuery({ queryKey: ['liked'], queryFn: api.liked }));
    for (const p of lists) if (!fresh(['playlist', p.id], 6 * 3600_000)) jobs.push(() => client.prefetchQuery({ queryKey: ['playlist', p.id], queryFn: () => api.playlist(p.id) }));
  };
  const next = async () => {
    timer = undefined;
    if (gone) return;
    const s = playerState();
    if (document.hidden || s.buffering || (s.playing && s.time < 5)) return void (timer = window.setTimeout(next, 5000));
    const job = jobs.shift();
    if (!job) return;
    await job().catch(() => undefined);
    if (!gone) timer = window.setTimeout(next, 1500);
  };
  timer = window.setTimeout(() => void fill().then(next, () => undefined), 6000);
  return () => {
    gone = true;
    window.clearTimeout(timer);
  };
}

/** Signed out: nothing of theirs stays on the device. */
export function forgetPages() {
  stop?.();
  stop = undefined;
  early = undefined;
  try {
    localStorage.removeItem(WHO);
  } catch {
    /* blocked */
  }
  if (isApp) void write((s) => s.clear()).catch(() => undefined);
}
