import fs from 'node:fs';
import type { StorageAlbum, StorageInfo } from '@tuna/shared';
import * as lidarr from '../clients/lidarr';
import { coverArtFor } from '../clients/public';
import { has } from '../connections';
import { t } from '../lib/i18n';
import { log } from '../lib/log';
import { HttpError } from '../lib/upstream';
import { scanNavidrome } from './getting';
import { norm } from './library';
import { listeners, playedAlbums } from './listens';
import { musicFolder } from './songs';

/**
 * Storage, for admins: how full the music's disk is, the biggest albums, and those here a month or
 * more that nobody has played; an album's files can go (Lidarr can get them again anytime).
 */
export async function storage(): Promise<StorageInfo> {
  if (!has.lidarr()) throw new HttpError(409, t('Needs Lidarr, in Connections below.'));
  const root = await musicFolder();
  const disk = root ? await fs.promises.statfs(root).then((s) => ({ total: s.blocks * s.bsize, free: s.bavail * s.bsize })).catch(() => undefined) : undefined;
  const all = (await lidarr.allAlbums()).filter((a) => (a.statistics?.trackFileCount ?? 0) > 0);
  const size = (a: lidarr.LAlbum) => a.statistics?.sizeOnDisk ?? 0;
  const played = new Set(listeners().flatMap((u) => playedAlbums(u)));
  const monthAgo = Date.now() - 30 * 86_400_000;
  const item = (a: lidarr.LAlbum): StorageAlbum => ({ id: a.id, title: a.title, artist: a.artist?.artistName ?? '', size: size(a), cover: coverArtFor(a.foreignAlbumId) });
  const bySize = [...all].sort((a, b) => size(b) - size(a));
  return {
    disk,
    music: all.reduce((n, a) => n + size(a), 0),
    biggest: bySize.slice(0, 10).map(item),
    unplayed: bySize
      .filter((a) => !played.has(`${norm(a.artist?.artistName ?? '')}|${norm(a.title)}`) && (!a.added || Date.parse(a.added) < monthAgo))
      .slice(0, 10)
      .map(item),
  };
}

/** An album's files go from the disk (through Lidarr, into its recycle bin where it has one). */
export async function deleteAlbumFiles(by: string, albumId: number): Promise<{ freed: number }> {
  const album = await lidarr.album(albumId);
  const files = await lidarr.trackFiles({ albumId });
  let freed = 0;
  for (const f of files) {
    await lidarr.deleteTrackFile(f.id);
    freed += f.size ?? 0;
  }
  log.info('storage', `${by} deleted "${album.title}" by ${album.artist?.artistName ?? '?'} from disk (${files.length} file${files.length === 1 ? '' : 's'})`);
  void scanNavidrome();
  return { freed };
}
