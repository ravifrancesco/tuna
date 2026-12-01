import fs from 'node:fs';
import type { ServerResponse } from 'node:http';
import path from 'node:path';
import type { Device, DeviceCommand, DevicesEvent, LastPlayed, Track } from '@tuna/shared';
import { config } from '../config';
import { ping, send } from '../lib/sse';
import { writeJson } from '../lib/storage';
import type { Session } from '../sessions';

/**
 * Someone's devices, as Spotify Connect: every open Tuna (a phone, a computer, a browser tab) says
 * what it's playing; the others show it, can control it, and can take the music over or hand it on.
 * One plays at a time: starting on one pauses the rest.
 */

interface Kept extends Device {
  queue: Track[];
  index: number;
  source?: unknown;
  lines: Set<ServerResponse>;
}

const people = new Map<string, Map<string, Kept>>();
const mine = (username: string) => {
  let m = people.get(username);
  if (!m) people.set(username, (m = new Map()));
  return m;
};

const shown = ({ id, name, kind, playing, track, position, at, played, queue, index, source }: Kept): Device => {
  const from = (source as { title?: unknown } | undefined)?.title;
  return { id, name, kind, playing, track, position, at, played, next: index >= 0 ? queue.slice(index + 1, index + 21) : [], from: typeof from === 'string' ? from : undefined };
};

function tell(d: Kept, event: Omit<DevicesEvent, 'now'>) {
  for (const line of d.lines) send(line, { now: Date.now(), ...event });
}

function everyone(username: string) {
  const devices = [...mine(username).values()].sort((a, b) => Number(b.playing) - Number(a.playing) || a.name.localeCompare(b.name)).map(shown);
  for (const d of mine(username).values()) tell(d, { devices });
}

/** A device's live line: the list of devices now and whenever it changes, and commands for it. */
export function openDevice(s: Session, id: string, name: string, kind: Device['kind'], line: ServerResponse) {
  const devices = mine(s.username);
  const d = devices.get(id) ?? { id, name, kind, playing: false, position: 0, at: Date.now(), queue: [], index: -1, lines: new Set<ServerResponse>() };
  Object.assign(d, { name, kind });
  d.lines.add(line);
  devices.set(id, d);
  everyone(s.username);
  const keep = setInterval(() => ping(line), 25_000);
  line.on('close', () => {
    clearInterval(keep);
    d.lines.delete(line);
    if (!d.lines.size) devices.delete(id);
    everyone(s.username);
  });
}

// ---- Where each person left off ----------------------------------------------------------------------
// What played last, on any device, kept on disk: a device opening later (or after the server's
// restarted) picks it up where it was.

const LAST = () => path.join(config.dataDir, 'last-played.json');
let lasts: Record<string, LastPlayed> | undefined;
const loadLasts = () => {
  if (!lasts) {
    try {
      lasts = JSON.parse(fs.readFileSync(LAST(), 'utf8')) as Record<string, LastPlayed>;
    } catch {
      lasts = {};
    }
  }
  return lasts;
};
let lastTimer: NodeJS.Timeout | undefined;
const saveLasts = () =>
  void (lastTimer ??= setTimeout(() => {
    lastTimer = undefined;
    try {
      writeJson(LAST(), loadLasts());
    } catch {
      /* next time */
    }
  }, 3000));

export const lastPlayed = (username: string): LastPlayed | null => loadLasts()[username] ?? null;

// What each person played from lately (an album, a playlist, a mix, Liked songs), newest first: Home's "In your net".
export interface PlayedFrom {
  kind: 'album' | 'playlist' | 'mix' | 'liked';
  id: string;
  title: string;
  at: number;
}
const FROM = () => path.join(config.dataDir, 'played-from.json');
let froms: Record<string, PlayedFrom[]> | undefined;
const loadFroms = () => {
  if (!froms) {
    try {
      froms = JSON.parse(fs.readFileSync(FROM(), 'utf8')) as Record<string, PlayedFrom[]>;
    } catch {
      froms = {};
    }
  }
  return froms;
};
let fromTimer: NodeJS.Timeout | undefined;
function playedFrom(username: string, source: unknown) {
  const s = source as { kind?: string; id?: string; title?: string } | undefined;
  if (!s || !['album', 'playlist', 'mix', 'liked'].includes(s.kind ?? '')) return;
  const id = s.kind === 'liked' ? '' : String(s.id ?? '');
  if (s.kind !== 'liked' && !id) return;
  const list = loadFroms()[username] ?? [];
  if (list[0]?.kind === s.kind && list[0].id === id) return void (list[0].at = Date.now());
  loadFroms()[username] = [{ kind: s.kind as PlayedFrom['kind'], id, title: String(s.title ?? ''), at: Date.now() }, ...list.filter((x) => !(x.kind === s.kind && x.id === id))].slice(0, 12);
  fromTimer ??= setTimeout(() => {
    fromTimer = undefined;
    try {
      writeJson(FROM(), loadFroms());
    } catch {
      /* next time */
    }
  }, 3000);
}
export const playedFromLately = (username: string): PlayedFrom[] => loadFroms()[username] ?? [];

/**
 * Where the phone apps' player is, out of sight (their page can't say): the song (one of the queue
 * kept), where in it, and whether it plays. The device it plays on, still listed, shows it too.
 */
export function whereNow(username: string, at: { id: string; index?: number; position: number; playing: boolean }) {
  const last = loadLasts()[username];
  if (!last || !at.id) return;
  const index = last.queue[at.index ?? -1]?.id === at.id ? at.index! : last.queue.findIndex((x) => x.id === at.id);
  if (index < 0) return;
  Object.assign(last, { index, position: at.position, at: Date.now() });
  saveLasts();
  const d = mine(username).get(last.device);
  if (d) {
    const played = at.playing || d.playing ? Date.now() : d.played;
    Object.assign(d, { playing: at.playing, index, position: at.position, at: Date.now(), played, track: d.queue[index] ?? last.queue[index] });
    everyone(username);
  }
}

/** What a device is playing now (`queue` only when it changed). */
export function report(s: Session, id: string, state: { playing: boolean; index: number; position: number; queue?: Track[]; source?: unknown }) {
  const devices = mine(s.username);
  const d = devices.get(id);
  if (!d) return;
  const wasPlaying = d.playing;
  if (state.queue) d.queue = state.queue;
  // Playing, or just stopped (where it paused): where this person left off. Opening Tuna with the
  // last queue isn't.
  if ((state.playing || wasPlaying) && d.queue.length && state.index >= 0) {
    loadLasts()[s.username] = { queue: d.queue.slice(0, 500), index: state.index, position: state.position, source: state.source, at: Date.now(), device: id, deviceName: d.name };
    saveLasts();
  }
  if (state.playing) playedFrom(s.username, state.source);
  // Playing now, or until now: when it last played (opening Tuna somewhere isn't playing there).
  const played = state.playing || d.playing ? Date.now() : d.played;
  Object.assign(d, { playing: state.playing, index: state.index, position: state.position, at: Date.now(), played, source: state.source, track: d.queue[state.index] });
  if (state.playing) {
    for (const o of devices.values()) {
      if (o === d || !o.playing) continue;
      o.playing = false;
      o.played = Date.now();
      tell(o, { command: { type: 'pause' } });
    }
  }
  everyone(s.username);
}

/** Play, pause, skip or seek on another device. */
export function command(s: Session, to: string, cmd: DeviceCommand) {
  const d = mine(s.username).get(to);
  if (d && cmd.type !== 'take') tell(d, { command: cmd });
}

/** The music moves to `to`: from where it's playing (or was last), carrying on where it was. */
export function transfer(s: Session, to: string) {
  const devices = mine(s.username);
  const target = devices.get(to);
  const from = [...devices.values()]
    .filter((d) => d !== target && d.queue.length && d.index >= 0)
    .sort((a, b) => Number(b.playing) - Number(a.playing) || (b.played ?? 0) - (a.played ?? 0) || b.at - a.at)[0];
  if (!target || !from) return false;
  const position = from.position + (from.playing ? (Date.now() - from.at) / 1000 : 0);
  tell(target, { command: { type: 'take', queue: from.queue, index: from.index, position, playing: true, source: from.source } });
  if (from.playing) {
    from.playing = false;
    from.played = Date.now();
    tell(from, { command: { type: 'pause' } });
  }
  return true;
}
