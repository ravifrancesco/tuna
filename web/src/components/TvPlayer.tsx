import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown } from 'lucide-react';
import { api } from '../api';
import { locale, t } from '../i18n';
import { getShown, seekShown, useRemote, useShown } from '../lib/devices';
import { clock } from '../lib/format';
import { isTV } from '../lib/native';
import { jump } from '../lib/player';
import { useTints } from '../lib/tint';
import { Controls, LikeNow } from './PlayerBar';
import { Cover } from './ui';

/** How long the remote is left alone before the controls fade, and before the player opens by itself. */
const FADE = 6_000;
const OPENS = { playing: 60_000, paused: 5 * 60_000 };
/** Where the picture sits, a little elsewhere every minute, so nothing stays burnt into the screen. */
const PLACES = [[0, 0], [2, -2], [-2, 1], [1, 2], [-1, -2], [2, 1], [-2, -1]];

const isBack = (e: KeyboardEvent) => e.key === 'Escape' || e.key === 'Backspace' || e.keyCode === 10009;

/** TVs: the player opens by itself, as a screensaver, once the remote has been left alone for a while. */
export function useTvScreensaver(shown: boolean, open: () => void) {
  const latest = useRef(open);
  latest.current = open;
  useEffect(() => {
    if (!isTV || shown) return;
    let last = Date.now();
    const touched = () => (last = Date.now());
    const timer = setInterval(() => {
      const s = getShown();
      if (!s.queue[s.index] || document.querySelector('[data-layer="top"]')) return;
      if (Date.now() - last > (s.playing ? OPENS.playing : OPENS.paused)) latest.current();
    }, 2000);
    window.addEventListener('keydown', touched, true);
    window.addEventListener('pointerdown', touched, true);
    return () => {
      clearInterval(timer);
      window.removeEventListener('keydown', touched, true);
      window.removeEventListener('pointerdown', touched, true);
    };
  }, [shown]);
}

/**
 * The player on a TV: the whole screen, to be read from the sofa. The controls go once the remote
 * has been left alone; any key brings them back.
 */
export function TvPlayer({ onClose, asleep = false }: { onClose: () => void; asleep?: boolean }) {
  const track = useShown((s) => s.queue[s.index]);
  const playing = useShown((s) => s.playing);
  const { tint } = useTints(track?.cover);
  const page = useRef<HTMLDivElement>(null);
  const [awake, setAwake] = useState(!asleep);
  const isAwake = useRef(awake);
  isAwake.current = awake;
  const timer = useRef<number | undefined>(undefined);
  const [place, setPlace] = useState(0);

  const wake = useCallback(() => {
    setAwake(true);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setAwake(false), FADE);
  }, []);
  const toPlay = () => page.current?.querySelector<HTMLElement>('.main-btn')?.focus({ preventScroll: true });

  useEffect(() => {
    toPlay();
    if (!asleep) wake();
    return () => clearTimeout(timer.current);
    // Only when it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    // Before lib/tv.ts's own: a key pressed with the controls away only brings them back.
    const key = (e: KeyboardEvent) => {
      if (isBack(e) || !/^(Arrow|Enter$| $)/.test(e.key) || document.querySelector('.menu')) return;
      const step = e.key === 'ArrowLeft' ? -10 : e.key === 'ArrowRight' ? 10 : 0;
      const seeking = step && document.activeElement?.classList.contains('tvp__line');
      if (!isAwake.current) toPlay();
      else if (seeking) {
        const s = getShown();
        seekShown(Math.max(0, Math.min((s.duration || 0) - 1, s.time + step)));
      }
      if (!isAwake.current || seeking) {
        e.preventDefault();
        e.stopPropagation();
      }
      wake();
    };
    window.addEventListener('keydown', key, true);
    window.addEventListener('pointermove', wake);
    return () => {
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('pointermove', wake);
    };
  }, [wake]);
  useEffect(() => {
    const moving = setInterval(() => setPlace((n) => (n + 1) % PLACES.length), 60_000);
    return () => clearInterval(moving);
  }, []);
  useEffect(() => {
    if (!track) onClose();
  }, [track, onClose]);
  if (!track) return null;
  const [x, y] = PLACES[place];
  return (
    <div
      className={`tvp ${awake ? 'tvp--awake' : ''} ${playing ? '' : 'tvp--paused'}`}
      ref={page}
      data-layer="top"
      role="dialog"
      aria-label={t('Now playing')}
      style={{ '--tint': tint } as React.CSSProperties}
    >
      <div className="tvp__drift" style={{ transform: `translate(${x}vh, ${y}vh)` }}>
        <Clock />
        <div className="tvp__song">
          <Cover cover={track.cover} size={1200} steady />
          <div className="tvp__text">
            <h1 className="tvp__title">{track.title}</h1>
            <p className="tvp__artist">{track.artist}</p>
            {track.album && track.album !== track.title && <p className="tvp__album">{track.album}</p>}
            <Words songId={track.id} />
          </div>
        </div>
        <Line />
      </div>
      <div className="tvp__controls">
        <button className="icon-btn" aria-label={t('Close')} onClick={onClose} data-close>
          <ChevronDown size={26} />
        </button>
        <Controls big />
        <LikeNow size={26} />
      </div>
    </div>
  );
}

function Clock() {
  const now = () => new Date().toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
  const [time, setTime] = useState(now);
  useEffect(() => {
    const timer = setInterval(() => setTime(now()), 5000);
    return () => clearInterval(timer);
  }, []);
  return <span className="tvp__clock">{time}</span>;
}

/** Where the song is; the remote's left and right move it 10 seconds. */
function Line() {
  const time = useShown((s) => s.time);
  const duration = useShown((s) => s.duration || s.queue[s.index]?.duration || 0);
  return (
    <div className="tvp__progress">
      <span>{clock(time)}</span>
      <div className="tvp__line" role="slider" tabIndex={0} aria-label={t('Position')} aria-valuemin={0} aria-valuemax={Math.round(duration)} aria-valuenow={Math.round(time)} aria-valuetext={clock(time)}>
        <i style={{ width: `${duration ? Math.min(100, (time / duration) * 100) : 0}%` }} />
      </div>
      <span>{clock(duration)}</span>
    </div>
  );
}

/** The lyrics around where the song is; without timed ones, the next songs. */
function Words({ songId }: { songId: string }) {
  const lyrics = useQuery({ queryKey: ['lyrics', songId], queryFn: () => api.lyrics(songId), staleTime: Infinity });
  const lines = lyrics.data?.synced ? lyrics.data.lines : [];
  const at = useShown((s) => {
    let i = -1;
    while (i + 1 < lines.length && (lines[i + 1].time ?? 0) <= s.time + 0.3) i++;
    return i;
  });
  const queue = useShown((s) => s.queue);
  const index = useShown((s) => s.index);
  const remote = useRemote();
  if (lyrics.isPending) return null;
  if (lines.length) {
    const first = Math.max(0, at);
    return (
      <div className="tvp__words">
        {lines.slice(first, first + 3).map((l, i) => (
          <p key={first + i} className={first + i === at ? 'on' : ''}>
            {l.text || '♪'}
          </p>
        ))}
      </div>
    );
  }
  const next = queue.slice(index + 1, index + 4);
  if (!next.length) return null;
  return (
    <div className="tvp__next">
      <small>{t('Next up')}</small>
      {next.map((s, i) => (
        <button key={index + 1 + i} disabled={Boolean(remote)} onClick={() => jump(index + 1 + i)}>
          <b>{s.title}</b> {s.artist}
        </button>
      ))}
    </div>
  );
}
