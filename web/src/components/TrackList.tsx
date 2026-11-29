import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { CircleArrowDown, Heart, ListEnd, MoreHorizontal, Pause, Play } from 'lucide-react';
import type { Track, WaitingSong } from '@tuna/shared';
import { t } from '../i18n';
import { useLiked } from '../lib/actions';
import { useOnDevice } from '../lib/downloads';
import { clock } from '../lib/format';
import { useRowGestures } from '../lib/gestures';
import { addToQueue, current, playTracks, toggle, usePlayer, type Source } from '../lib/player';
import { SongGet } from './GetButton';
import { showMenu, TrackMenu } from './Menu';
import { Cover, toast } from './ui';

/**
 * Songs in a list: the number (play on hover), title and artist, album, like, length, menu.
 * `numbers`: album order (track numbers) instead of covers. `waiting`: songs not in the library
 * yet (imported from Spotify), greyed out where they belong. `added`: when each song went in, for
 * the date shown while dragging the scrollbar (DateScroller).
 */
export function TrackList({
  tracks,
  source,
  numbers,
  compact,
  onRemove,
  waiting = [],
  added,
}: {
  tracks: Track[];
  source: Source;
  numbers?: boolean;
  compact?: boolean;
  onRemove?: (index: number) => void;
  waiting?: WaitingSong[];
  added?: (string | null)[];
}) {
  // Rows draw again only when their own song changes (a long Liked songs has thousands): what they
  // call is the same each time, and finds the list as it is now.
  const now = useRef({ tracks, source, onRemove });
  now.current = { tracks, source, onRemove };
  const play = useCallback((i: number) => playTracks(now.current.tracks, i, now.current.source, { shuffle: false }), []);
  const remove = useCallback((i: number) => now.current.onRemove?.(i), []);
  const after = new Map<number, WaitingSong[]>();
  for (const w of waiting) after.set(w.after, [...(after.get(w.after) ?? []), w]);
  const rows: React.ReactNode[] = [];
  let n = 0;
  const later = (i: number) => after.get(i)?.forEach((w, j) => rows.push(<WaitingRow key={`w${i}-${j}`} song={w} n={numbers && w.track ? w.track : ++n} showCover={!numbers} showAlbum={!compact} />));
  later(-1);
  tracks.forEach((tr, i) => {
    n++;
    rows.push(<TrackRow key={`${tr.id}-${i}`} track={tr} added={added?.[i]} n={numbers ? (tr.track ?? i + 1) : n} showCover={!numbers} showAlbum={!compact} index={i} play={play} remove={onRemove ? remove : undefined} />);
    later(i);
  });
  const box = useRef<HTMLDivElement>(null);
  const [from, to, rowHeight] = useNearby(box, rows.length);
  return (
    <div ref={box} className={`tracks ${compact ? 'tracks--compact' : ''} ${numbers ? 'tracks--numbers' : ''}`} role="list">
      {from > 0 && <div style={{ height: from * rowHeight }} aria-hidden />}
      {rows.slice(from, to)}
      {to < rows.length && <div style={{ height: (rows.length - to) * rowHeight }} aria-hidden />}
    </div>
  );
}

/** Lists longer than this draw only the rows on screen and a few screens' worth round them. */
const LONG = 150;
const AROUND = 40;

/**
 * A long list's rows near the screen (from, to) and their height: the rest are room kept for them,
 * so a Liked songs of thousands opens at once and scrolls (and its scrollbar drags) evenly.
 */
function useNearby(box: React.RefObject<HTMLDivElement | null>, count: number): [number, number, number] {
  const long = count > LONG;
  const [range, setRange] = useState<[number, number]>([0, AROUND * 2]);
  const [rowHeight, setRowHeight] = useState(56);
  useEffect(() => {
    const list = box.current;
    if (!long || !list) return;
    let scroller: HTMLElement | null = list.parentElement;
    while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
    let frame = 0;
    const update = () => {
      frame = 0;
      const drawn = list.querySelectorAll<HTMLElement>(':scope > [role="listitem"]');
      let h = rowHeight;
      if (drawn.length > 4) {
        const measured = (drawn[drawn.length - 1].getBoundingClientRect().bottom - drawn[0].getBoundingClientRect().top) / drawn.length;
        if (measured > 20 && measured < 200 && Math.abs(measured - h) > 0.5) setRowHeight((h = measured));
      }
      const top = list.getBoundingClientRect().top - (scroller ? scroller.getBoundingClientRect().top : 0);
      const first = Math.max(0, Math.floor(-top / h));
      const last = Math.min(count, Math.ceil(((scroller?.clientHeight ?? window.innerHeight) - top) / h));
      setRange((r) => (r[0] <= Math.max(0, first - AROUND / 2) && r[1] >= Math.min(count, last + AROUND / 2) ? r : [Math.max(0, first - AROUND), Math.min(count, last + AROUND)]));
    };
    const soon = () => void (frame ||= requestAnimationFrame(update));
    update();
    (scroller ?? window).addEventListener('scroll', soon, { passive: true });
    window.addEventListener('resize', soon);
    return () => {
      cancelAnimationFrame(frame);
      (scroller ?? window).removeEventListener('scroll', soon);
      window.removeEventListener('resize', soon);
    };
  }, [box, long, count, rowHeight]);
  return long ? [Math.min(range[0], count), Math.min(range[1], count), rowHeight] : [0, count, rowHeight];
}

/** A song that isn't in the library yet: where it belongs, not playable, with Get for just it. */
const WaitingRow = memo(function WaitingRow({ song, n, showCover, showAlbum }: { song: WaitingSong; n: number; showCover: boolean; showAlbum: boolean }) {
  return (
    <div className="track track--waiting" role="listitem" aria-disabled data-added={song.added}>
      <div className="track__n">
        <span>{n}</span>
      </div>
      <div className="track__main">
        {showCover && <div className="cover" />}
        <div className="track__text">
          <span className="track__title">{song.title}</span>
          <span className="track__artist">{song.artist}</span>
        </div>
      </div>
      {showAlbum && <div className="track__album">{song.album}</div>}
      <div className="track__get">
        <SongGet song={song} get={song.get} album={song.album} />
      </div>
    </div>
  );
});

const TrackRow = memo(function TrackRow({
  track,
  added,
  n,
  showCover,
  showAlbum,
  index,
  play,
  remove,
}: {
  track: Track;
  added?: string | null;
  n: number;
  showCover: boolean;
  showAlbum: boolean;
  index: number;
  play: (i: number) => void;
  remove?: (i: number) => void;
}) {
  const onPlay = () => play(index);
  const onRemove = remove && (() => remove(index));
  // Only the row playing hears about play and pause (not every row of the list).
  const isCurrent = usePlayer((s) => s.queue[s.index]?.id === track.id);
  const playing = usePlayer((s) => s.queue[s.index]?.id === track.id && s.playing);
  const [liked, toggleLike] = useLiked('track', track.id, track.liked);
  const onDevice = useOnDevice(track.id);
  const menu = (e: React.MouseEvent) => showMenu(e, <TrackMenu track={track} onRemove={onRemove} />);
  // Phones: swipe right to queue it, left to like it, hold for the menu.
  const swipe = useRowGestures({
    onRight: () => (addToQueue([track]), toast(t('Added to the queue'))),
    onLeft: () => (toggleLike(), toast(liked ? t('Removed from liked songs') : t('Added to liked songs'))),
    onHold: (at) => showMenu(at, <TrackMenu track={track} onRemove={onRemove} />),
  });
  return (
    <div className={`swipe ${swipe.past ? `swipe--${swipe.past}` : ''}`} role="listitem" data-added={added ?? undefined}>
      {swipe.dx !== 0 && (
        <div className="swipe__back" aria-hidden>
          <ListEnd size={20} />
          <Heart size={20} fill={liked ? 'none' : 'currentColor'} />
        </div>
      )}
      <div
        className={`track ${isCurrent ? 'playing' : ''} ${swipe.dx ? 'moving' : ''}`}
        style={swipe.dx ? { transform: `translateX(${swipe.dx}px)` } : undefined}
        {...swipe.handlers}
        onClick={(e) => (e.target as HTMLElement).closest('button, a, input') || onPlay()}
        onContextMenu={(e) => swipe.fromTouch(e) || menu(e)}
      >
        <div className="track__n">
          <span>{n}</span>
          <button className="icon-btn" aria-label={t('Play {title}', { title: track.title })} onClick={() => (isCurrent && current() ? toggle() : onPlay())}>
            {playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
          </button>
        </div>
        <div className="track__main">
          {showCover && <Cover cover={track.cover} size={100} />}
          <div className="track__text">
            <button className="track__title" style={{ textAlign: 'left', maxWidth: '100%' }} onClick={onPlay}>
              {track.title}
            </button>
            <span className="track__artist">
              {onDevice && <CircleArrowDown size={13} className="on-device" aria-label={t('Downloaded')} />}
              {track.artistId ? <Link to={`/artist/${track.artistId}`}>{track.artist}</Link> : track.artist}
            </span>
          </div>
        </div>
        {showAlbum && <div className="track__album">{track.albumId ? <Link to={`/album/${track.albumId}`}>{track.album}</Link> : track.album}</div>}
        <button className={`icon-btn like ${liked ? 'on' : ''}`} aria-label={liked ? t('Remove from liked songs') : t('Add to liked songs')} onClick={toggleLike}>
          <Heart size={17} fill={liked ? 'currentColor' : 'none'} />
        </button>
        <div className="track__time">{clock(track.duration)}</div>
        <button className="icon-btn" aria-label={t('More')} onClick={menu}>
          <MoreHorizontal size={18} />
        </button>
      </div>
    </div>
  );
});
