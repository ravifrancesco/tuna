import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config';

/** Pictures people gave their playlists: kept by Tuna (Navidrome makes a playlist's from its songs). */
const DIR = () => path.join(config.dataDir, 'playlist-covers');
const fileOf = (id: string) => path.join(DIR(), encodeURIComponent(id));

/** A playlist's own picture as a cover id ("tuna-pl-{id}-{when}", changing with it), if it has one. */
export function playlistCover(id: string): string | undefined {
  try {
    return `tuna-pl-${id}-${Math.round(fs.statSync(fileOf(id)).mtimeMs)}`;
  } catch {
    return undefined;
  }
}

export async function setPlaylistCover(id: string, picture: string) {
  await fs.promises.mkdir(DIR(), { recursive: true });
  await fs.promises.copyFile(picture, fileOf(id));
}

/** The picture behind a cover id from playlistCover, and what it is. */
export function playlistCoverFile(coverId: string): { file: string; type: string } | undefined {
  const m = /^tuna-pl-(.+)-\d+$/.exec(coverId);
  if (!m) return;
  const file = fileOf(m[1]);
  try {
    const head = Buffer.alloc(12);
    const fd = fs.openSync(file, 'r');
    fs.readSync(fd, head, 0, 12, 0);
    fs.closeSync(fd);
    const type = head.toString('hex', 0, 4) === '89504e47' ? 'image/png' : head.toString('latin1', 8, 12) === 'WEBP' ? 'image/webp' : 'image/jpeg';
    return { file, type };
  } catch {
    return undefined;
  }
}
