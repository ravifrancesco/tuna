import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Airplay, AudioLines, Bluetooth, Car, Cast, Check, ChevronDown, GripVertical, Headphones, Maximize2, Minimize2, MonitorSpeaker, MoreHorizontal, Speaker, Tv, X } from 'lucide-react';
import type { NativeOutput, Track } from '@tuna/shared';
import { api } from '../api';
import { t } from '../i18n';
import { useOnDevice } from '../lib/downloads';
import { isPhoneApp, nativeAudio } from '../lib/native';
import { useRowGestures } from '../lib/gestures';
import { browserOutputs, clearQueue, jump, moveInQueue, playingAs, removeFromQueue, usePlayer } from '../lib/player';
import { QUALITIES, setQuality } from '../lib/quality';
import { coverUrl, useMe } from '../lib/session';
import { useTints } from '../lib/tint';
import { Item, showMenu, TrackMenu } from './Menu';
import { EqualizerItem } from './Equalizer';
import { DeviceIcon } from './Devices';
import { deviceId, others, playOn, seekShown, useDevices, useRemote, useShown } from '../lib/devices';
import { SleepChip, SleepItem } from './Sleep';
import { hasEq } from '../lib/eq';
import { TogetherChip, TogetherItem } from './Together';
import { Controls, LikeNow } from './PlayerBar';
import { WaveProgress } from './Waveform';
import { DownloadedMark } from './DownloadButton';
import { Cover, Empty, Spinner, toast } from './ui';

/**
 * The full-screen player: the cover, the controls, and the lyrics or the queue beside it. Music on
 * another of your devices: its song, where it's playing, and Play here.
 */
export function NowPlaying({ tab: firstTab, onClose }: { tab?: 'lyrics' | 'queue'; onClose: () => void }) {
  const track = useShown((s) => s.queue[s.index]);
  const source = useShown((s) => s.source);
  const remote = useRemote();
  const onDevice = useOnDevice(track?.id ?? '');
  const extras = useRef<HTMLDivElement>(null);
  useNamesFit(extras);
  // Lyrics, or the queue when the song has none. Picking the queue holds; picking the lyrics only
  // holds for that song.
  const [picked, setPicked] = useState(firstTab && { tab: firstTab, song: track?.id });
  const lyrics = useQuery({ queryKey: ['lyrics', track?.id], queryFn: () => api.lyrics(track!.id), enabled: Boolean(track), staleTime: Infinity });
  const together = useTogether(track?.id, coverUrl(track?.cover, 1200));
  // Closing with the arrow (or Escape): it sinks back down into the player, then goes.
  const [leaving, setLeaving] = useState(false);
  const leave = useCallback(() => {
    setLeaving(true);
    setTimeout(onClose, 200);
  }, [onClose]);
  const noLyrics = lyrics.isError || (lyrics.isSuccess && !lyrics.data.lines.length);
  const tab = picked && (picked.tab === 'queue' || picked.song === track?.id) ? picked.tab : noLyrics ? 'queue' : 'lyrics';
  // Phones: three stops, one above the other. The player, with the lyrics (or queue) card peeking
  // below it; the controls with the card under them, where a swipe up lands; the card on its own.
  const page = useRef<HTMLDivElement>(null);
  const second = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  // While the card only peeks below the player, neither chip is lit: what's under it is unseen.
  const [down, setDown] = useState(true);
  const go = (to: Element | null | undefined, smooth = true) => {
    const p = page.current;
    if (p && p.scrollHeight > p.clientHeight) p.scrollTo({ top: to ? stopAt(to) : 0, behavior: smooth ? 'smooth' : 'auto' });
  };
  const toPanel = (smooth = true) => go(page.current?.querySelector('.now__left > .wave'), smooth);
  const toFull = () => go(second.current);
  const toPlayer = () => go(null);
  useEffect(() => {
    const p = page.current;
    if (!p) return;
    const seen = () => {
      setDown(p.scrollTop < 24);
      setFull(Boolean(second.current) && p.scrollTop >= stopAt(second.current!) - 4);
    };
    seen();
    p.addEventListener('scroll', seen, { passive: true });
    return () => p.removeEventListener('scroll', seen);
  }, []);
  // Phones: pulling the player down from the top closes it, like the arrow does.
  useEffect(() => {
    const p = page.current;
    if (!p) return;
    let from: number | undefined;
    let dy = 0;
    let at = 0;
    const start = (e: TouchEvent) => {
      const onSeekBar = (e.target as Element).closest('.wave, input');
      from = p.scrollTop <= 0 && !onSeekBar && matchMedia('(max-width: 899px)').matches ? e.touches[0].clientY : undefined;
      dy = 0;
      at = Date.now();
    };
    const move = (e: TouchEvent) => {
      if (from === undefined) return;
      dy = e.touches[0].clientY - from;
      // Upwards is the card's swipe, not this.
      if (dy <= 0 && !p.style.transform) {
        from = undefined;
        return;
      }
      e.preventDefault();
      p.style.transition = 'none';
      p.style.transform = `translateY(${Math.max(0, dy)}px)`;
    };
    const end = () => {
      if (from === undefined) return;
      from = undefined;
      p.style.transition = 'transform 0.22s ease';
      if (dy > 140 || (dy > 50 && Date.now() - at < 250)) {
        p.style.transform = 'translateY(100%)';
        setTimeout(onClose, 200);
      } else p.style.transform = '';
    };
    p.addEventListener('touchstart', start, { passive: true });
    p.addEventListener('touchmove', move, { passive: false });
    p.addEventListener('touchend', end);
    p.addEventListener('touchcancel', end);
    return () => {
      p.removeEventListener('touchstart', start);
      p.removeEventListener('touchmove', move);
      p.removeEventListener('touchend', end);
      p.removeEventListener('touchcancel', end);
    };
  }, [onClose]);
  const open = (next: 'lyrics' | 'queue') => {
    setPicked({ tab: next, song: track?.id });
    // Expanded, it stays expanded.
    if (!full) toPanel();
  };
  useEffect(() => {
    if (firstTab) requestAnimationFrame(() => toPanel(false));
    // Only when it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const { tint, bright } = useTints(track?.cover);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && leave();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [leave]);
  useEffect(() => {
    if (!track) onClose();
  }, [track, onClose]);
  if (!track) return null;
  const from = source?.title && (
    <>
      {t('Playing from')}
      <b>{source.title}</b>
    </>
  );
  return (
    <div className={`now ${down ? 'now--down' : ''} ${leaving ? 'now--leaving' : ''}`} ref={page} data-layer="top" style={{ '--tint': tint, '--bright': bright } as React.CSSProperties} role="dialog" aria-label={t('Now playing')}>
      <div className="now__top">
        <button className="icon-btn" aria-label={t('Close')} onClick={leave} data-close>
          <ChevronDown size={26} />
        </button>
        <div className="now__from">{from}</div>
        <button
          className="icon-btn"
          aria-label={t('More')}
          onClick={(e) =>
            showMenu(
              e,
              <>
                <TrackMenu track={track} playing />
                {/* Play together, the sleep timer and the equalizer: this device's own. */}
                {!remote && (
                  <>
                    <hr />
                    <PlayOnItem at={{ clientX: e.clientX, clientY: e.clientY }} />
                    <TogetherItem />
                    <SleepItem />
                    {hasEq && <EqualizerItem />}
                  </>
                )}
              </>,
            )
          }
        >
          <MoreHorizontal size={22} />
        </button>
      </div>
      <div className={`now__left ${together ? '' : 'is-gathering'}`}>
        <Cover cover={track.cover} size={1200} steady />
        <div className="now__info">
          <div>
            <Link className="now__title" to={track.albumId ? `/album/${track.albumId}` : '#'} onClick={onClose}>
              {track.title}
            </Link>
            <Link className="now__artist" to={track.artistId ? `/artist/${track.artistId}` : '#'} onClick={onClose}>
              {onDevice && <DownloadedMark />}
              {track.artist}
            </Link>
          </div>
          <LikeNow size={26} />
        </div>
        <WaveProgress />
        <Controls big />
        <div className="now__extras" ref={extras}>
          {remote ? (
            <>
              <OutputButton />
              <button className="btn btn--primary btn--small" onClick={() => void playOn(deviceId)}>
                {t('Play here')}
              </button>
            </>
          ) : (
            <>
              <TogetherChip />
              <SleepChip />
              <OutputButton />
              <QualityBadge />
            </>
          )}
        </div>
      </div>
      <div className="now__right" ref={second}>
        {/* Wide: over the lyrics (or queue), level with the top of the cover. */}
        {from && <div className="now__from now__source">{from}</div>}
        <div className="now__head">
          {/* Phones: the card peeks below the player; swipe up (or tap the handle) for the lyrics, down to go back. */}
          <button className="now__grab" aria-label={tab === 'lyrics' ? t('Lyrics') : t('Queue')} onClick={() => (page.current && page.current.scrollTop > 10 ? toPlayer() : toPanel())} />
          <div className="now__tabs chips">
            <button className={`chip ${tab === 'lyrics' ? 'on' : ''}`} onClick={() => open('lyrics')}>
              {t('Lyrics')}
            </button>
            <button className={`chip ${tab === 'queue' ? 'on' : ''}`} onClick={() => open('queue')}>
              {t('Queue')}
            </button>
          </div>
          <button className="icon-btn now__expand" aria-label={full ? t('Collapse') : t('Expand')} onClick={() => (full ? toPanel() : toFull())}>
            {full ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
          </button>
        </div>
        <div className="now__panel">{tab === 'lyrics' ? <LyricsView songId={track.id} /> : remote ? <RemoteQueue /> : <QueueView onClose={onClose} />}</div>
      </div>
    </div>
  );
}

/** Where the phone page scrolls to for this stop: the element's top, less its scroll margin. */
function stopAt(el: Element): number {
  return el instanceof HTMLElement ? el.offsetTop - parseFloat(getComputedStyle(el).scrollMarginTop || '0') : 0;
}

const OUTPUT_ICONS: Record<NativeOutput['kind'], typeof Speaker> = { phone: MonitorSpeaker, headphones: Headphones, bluetooth: Bluetooth, airplay: Airplay, cast: Cast, car: Car, tv: Tv, speaker: Speaker };

/**
 * Where it plays: your other devices with Tuna open (the music moves there), and from the apps, the
 * phone itself or AirPods, a car, a speaker, named. Music on another of your devices: that one, lit.
 */
/**
 * The device's name beside the sound quality only while both fit whole; otherwise the device shows
 * as its icon (its menu has the name), so the sound quality is never cut short.
 */
function useNamesFit(row: RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => {
    const el = row.current;
    if (!el) return;
    // Measured with the name shown and nothing shrunk: does it all fit?
    const check = () => {
      el.classList.remove('now__extras--icon');
      el.classList.add('now__extras--measure');
      const fits = el.scrollWidth <= el.clientWidth + 1;
      el.classList.remove('now__extras--measure');
      el.classList.toggle('now__extras--icon', !fits);
    };
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    const mo = new MutationObserver(check);
    mo.observe(el, { subtree: true, childList: true, characterData: true });
    return () => {
      ro.disconnect();
      mo.disconnect();
    };
  }, [row]);
}

/** Your devices with Tuna open, to move the music to; and the system's speakers and headphones. */
function PlayOnMenu({ rest, choose, at }: { rest: ReturnType<typeof others>; choose?: (at: DOMRect) => void; at: DOMRect }) {
  return (
    <>
      <div className="menu__head">
        <b>{t('Play on')}</b>
      </div>
      <Item icon={<MonitorSpeaker size={18} />} onClick={() => void playOn(deviceId)}>
        {t('This device')}
      </Item>
      {rest.map((d) => (
        <Item key={d.id} icon={<DeviceIcon kind={d.kind} />} onClick={() => void playOn(d.id)}>
          {d.playing ? t('{name} · playing', { name: d.name }) : d.name}
        </Item>
      ))}
      {choose && (
        <Item icon={<Headphones size={18} />} onClick={() => choose(at)}>
          {t('Speakers and headphones')}
        </Item>
      )}
    </>
  );
}

/** Phones: your other devices with Tuna open are in the player's menu (the button opens the system's list). */
function PlayOnItem({ at }: { at: { clientX: number; clientY: number } }) {
  const rest = others(useDevices());
  if (!isPhoneApp || !rest.length) return null;
  return (
    <Item icon={<MonitorSpeaker size={18} />} onClick={() => showMenu(at, <PlayOnMenu rest={rest} at={new DOMRect(at.clientX, at.clientY)} />)}>
      {t('Play on another device')}
    </Item>
  );
}

function OutputButton() {
  const output = usePlayer((s) => s.output);
  const remote = useRemote();
  const rest = others(useDevices());
  const cast = browserOutputs;
  const choose = nativeAudio?.outputs ?? (cast && (() => cast()));
  if (!choose && !rest.length) return null;
  const Icon = OUTPUT_ICONS[output?.kind ?? 'phone'] ?? MonitorSpeaker;
  const away = output && output.kind !== 'phone';
  const open = (e: React.MouseEvent<HTMLButtonElement>) => {
    const at = e.currentTarget.getBoundingClientRect();
    // Phones go straight to the system's list (AirPlay, Bluetooth, the car); elsewhere, or while
    // another device plays, Tuna's own.
    if (!rest.length || (isPhoneApp && choose && !remote)) return choose?.(at);
    showMenu(e, <PlayOnMenu rest={rest} choose={choose} at={at} />);
  };
  if (remote) {
    return (
      <button className="quality output output--remote" aria-label={t('Play on another device')} onClick={open}>
        <DeviceIcon kind={remote.kind} size={14} />
        <span className="output__name">{t('Playing on {name}', { name: remote.name })}</span>
      </button>
    );
  }
  return (
    <button className={`quality output ${away ? 'on' : ''}`} aria-label={t('Play on another device')} title={away ? output.name : undefined} onClick={open}>
      <Icon size={14} />
      {away && <span className="output__name">{output.name}</span>}
    </button>
  );
}

function QualityBadge() {
  const track = usePlayer((s) => s.queue[s.index]);
  usePlayer((s) => s.mobileData);
  const me = useMe();
  if (!track || !me) return null;
  const chosen = QUALITIES.find((q) => q.value === me.prefs.quality);
  return (
    <button
      className="quality"
      aria-label={t('Sound quality')}
      onClick={(e) =>
        showMenu(
          e,
          <>
            <div className="menu__head">
              <b>{t('Sound quality')}</b>
            </div>
            <hr />
            {QUALITIES.map((q) => (
              <Item key={q.value} icon={me.prefs.quality === q.value ? <Check size={18} /> : <span style={{ width: 18 }} />} onClick={() => void setQuality(q.value)}>
                <span>
                  {q.label()}
                  <small className="muted" style={{ display: 'block', fontSize: 12 }}>
                    {q.detail()}
                  </small>
                </span>
              </Item>
            ))}
          </>,
        )
      }
    >
      <AudioLines size={14} />
      <span className="quality__as">{playingAs(track)}</span>
      {chosen && me.prefs.quality !== 'original' && <span className="quality__level">{chosen.label()}</span>}
    </button>
  );
}

const lyricsOf = (id: string) => ({ queryKey: ['lyrics', id], queryFn: () => api.lyrics(id), staleTime: Infinity });

function LyricsView({ songId }: { songId: string }) {
  const lyrics = useQuery(lyricsOf(songId));
  const reported = useShown((s) => s.time);
  const playing = useShown((s) => s.playing && !s.buffering);
  const box = useRef<HTMLDivElement>(null);
  const lines = lyrics.data?.lines ?? [];
  const synced = Boolean(lyrics.data?.synced);
  // The apps' players say where they are about once a second: in between, the lyrics move on by themselves.
  // (Kept as it's drawn, so a new song never starts from the last one's time.)
  const said = useRef({ time: reported, at: performance.now() });
  if (said.current.time !== reported) said.current = { time: reported, at: performance.now() };
  const [, tick] = useState(0);
  useEffect(() => {
    if (!playing || !synced) return;
    const timer = setInterval(() => tick((n) => n + 1), 200);
    return () => clearInterval(timer);
  }, [playing, synced]);
  const time = said.current.time + (playing ? Math.min(1.5, (performance.now() - said.current.at) / 1000) : 0);
  // Scrolling the lyrics yourself stops them following the song, until a few quiet seconds or a tap.
  const [away, setAway] = useState(false);
  const touched = useRef(0);
  useEffect(() => {
    const scroller = box.current?.closest<HTMLElement>('.now__panel');
    if (!scroller) return;
    const mark = () => {
      touched.current = Date.now();
      setAway(true);
    };
    scroller.addEventListener('wheel', mark, { passive: true });
    scroller.addEventListener('touchmove', mark, { passive: true });
    return () => {
      scroller.removeEventListener('wheel', mark);
      scroller.removeEventListener('touchmove', mark);
    };
  }, [lines.length]);
  useEffect(() => {
    if (!away) return;
    const timer = setInterval(() => Date.now() - touched.current > 5000 && setAway(false), 1000);
    return () => clearInterval(timer);
  }, [away]);
  // Another song: from its top, following along.
  useEffect(() => {
    setAway(false);
    box.current?.closest<HTMLElement>('.now__panel')?.scrollTo({ top: 0 });
  }, [songId]);
  const at = useMemo(() => {
    if (!synced) return -1;
    let i = -1;
    for (let j = 0; j < lines.length; j++) if ((lines[j].time ?? 0) <= time + 0.25) i = j;
    return i;
  }, [lines, time, synced]);
  useEffect(() => {
    if (at < 0 || away) return;
    // Scroll the lyrics alone (scrollIntoView would move the whole screen on phones), keeping the
    // line in the middle of what's on screen: on phones the card can run past the bottom.
    const el = box.current?.querySelector<HTMLElement>(`[data-i="${at}"]`);
    const scroller = box.current?.closest<HTMLElement>('.now__panel');
    if (!el || !scroller) return;
    const r = scroller.getBoundingClientRect();
    const seen = Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0);
    const view = seen > 120 ? seen : scroller.clientHeight;
    scroller.scrollTo({ top: el.offsetTop - scroller.offsetTop - view / 2 + el.clientHeight / 2, behavior: 'smooth' });
  }, [at, away, lines]);
  if (lyrics.isLoading) return <Spinner />;
  if (!lines.length) return <Empty>{t('No lyrics for this song')}</Empty>;
  return (
    <div className={`lyrics ${synced ? '' : 'lyrics--plain'}`} ref={box}>
      {lines.map((l, i) => (
        <p key={i} data-i={i} className={i === at ? 'now-line' : i < at ? 'past' : ''} onClick={() => synced && l.time !== undefined && seekShown(l.time)}>
          {l.text || '♪'}
        </p>
      ))}
      {away && synced && (
        <button className="chip lyrics__follow" onClick={() => setAway(false)}>
          {t('Follow along')}
        </button>
      )}
    </div>
  );
}

function QueueView({ onClose }: { onClose: () => void }) {
  const queue = usePlayer((s) => s.queue);
  const index = usePlayer((s) => s.index);
  const source = usePlayer((s) => s.source);
  const now = queue[index];
  const upcoming = queue.slice(index + 1, index + 101);
  // Dragging a song by its handle: where it was, where it would go, and how far the finger is.
  const [drag, setDrag] = useState<{ from: number; to: number; dy: number }>();
  const dragging = useRef(drag);
  dragging.current = drag;
  const rowHeight = useRef(56);
  const order = upcoming.map((_, i) => i);
  if (drag) order.splice(drag.to, 0, ...order.splice(drag.from, 1));
  const startDrag = (from: number) => (e: React.PointerEvent) => {
    const row = (e.currentTarget as HTMLElement).closest('.swipe');
    rowHeight.current = row?.getBoundingClientRect().height || 56;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* the pointer's already gone */
    }
    const y0 = e.clientY;
    const move = (ev: PointerEvent) => {
      const dy = ev.clientY - y0;
      const to = Math.max(0, Math.min(upcoming.length - 1, from + Math.round(dy / rowHeight.current)));
      setDrag({ from, to, dy });
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      const d = dragging.current;
      if (d && d.to !== d.from) moveInQueue(index + 1 + d.from, index + 1 + d.to);
      setDrag(undefined);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    setDrag({ from, to: from, dy: 0 });
  };
  return (
    <div className="queue">
      <h3>{t('Now playing')}</h3>
      {now && <QueueRow trackIndex={index} />}
      {upcoming.length > 0 && (
        <div className="queue__head">
          <h3>{source?.title ? t('Next from {name}', { name: source.title }) : t('Next up')}</h3>
          <button className="btn btn--small" onClick={() => (clearQueue(), toast(t('Queue cleared')))}>
            {t('Clear')}
          </button>
        </div>
      )}
      <div className={`queue__list ${drag ? 'dragging' : ''}`}>
        {order.map((i, at) => (
          <QueueRow
            key={`${queue[index + 1 + i].id}-${index + 1 + i}`}
            trackIndex={index + 1 + i}
            onClose={onClose}
            onGrip={startDrag(i)}
            lift={drag?.from === i ? drag.dy - (at - i) * rowHeight.current : undefined}
          />
        ))}
      </div>
      {!upcoming.length && <Empty>{t('Nothing else queued')}</Empty>}
    </div>
  );
}

/** Music on another of your devices: its song, and what comes next there. */
function RemoteQueue() {
  const queue = useShown((s) => s.queue);
  const source = useShown((s) => s.source);
  const [now, ...upcoming] = queue;
  const row = (track: Track, key: string, isNow = false) => (
    <div className="swipe" key={key}>
      <div className={`track ${isNow ? 'playing' : ''}`} onContextMenu={(e) => (e.preventDefault(), showMenu(e, <TrackMenu track={track} />))}>
        <div className="track__main">
          <Cover cover={track.cover} size={100} steady />
          <div className="track__text">
            <span className="track__title">{track.title}</span>
            <span className="track__artist">{track.artist}</span>
          </div>
        </div>
        <span />
        <button className="icon-btn" aria-label={t('More')} onClick={(e) => showMenu(e, <TrackMenu track={track} />)}>
          <MoreHorizontal size={18} />
        </button>
      </div>
    </div>
  );
  return (
    <div className="queue">
      <h3>{t('Now playing')}</h3>
      {now && row(now, 'now', true)}
      {upcoming.length > 0 && (
        <div className="queue__head">
          <h3>{source?.title ? t('Next from {name}', { name: source.title }) : t('Next up')}</h3>
        </div>
      )}
      <div className="queue__list">{upcoming.map((track, i) => row(track, `${track.id}-${i}`))}</div>
      {!upcoming.length && <Empty>{t('Nothing else queued')}</Empty>}
    </div>
  );
}

function QueueRow({ trackIndex, onGrip, lift }: { trackIndex: number; onClose?: () => void; onGrip?: (e: React.PointerEvent) => void; lift?: number }) {
  const track = usePlayer((s) => s.queue[trackIndex]);
  const isNow = usePlayer((s) => s.index === trackIndex);
  const menu = (at: { clientX: number; clientY: number }) => track && showMenu(at, <TrackMenu track={track} queueIndex={isNow ? undefined : trackIndex} />);
  // Phones: swipe a coming song left to take it out, hold for the menu.
  const swipe = useRowGestures({
    onLeft: isNow ? undefined : () => (removeFromQueue(trackIndex), toast(t('Removed from the queue'))),
    onHold: menu,
  });
  if (!track) return null;
  const dx = swipe.dx;
  return (
    <div className={`swipe ${swipe.past ? `swipe--${swipe.past}` : ''} ${lift !== undefined ? 'lifted' : ''}`} style={lift !== undefined ? { transform: `translateY(${lift}px)` } : undefined}>
      {dx !== 0 && (
        <div className="swipe__back swipe__back--remove" aria-hidden>
          <span />
          <X size={20} />
        </div>
      )}
      <div
        className={`track ${isNow ? 'playing' : ''} ${dx ? 'moving' : ''}`}
        style={dx ? { transform: `translateX(${dx}px)` } : undefined}
        {...swipe.handlers}
        onDoubleClick={() => jump(trackIndex)}
        onContextMenu={(e) => swipe.fromTouch(e) || (e.preventDefault(), menu(e))}
      >
        <div className="track__main">
          <Cover cover={track.cover} size={100} steady />
          <div className="track__text">
            <button className="track__title" style={{ textAlign: 'left', maxWidth: '100%' }} onClick={() => jump(trackIndex)}>
              {track.title}
            </button>
            <span className="track__artist">{track.artist}</span>
          </div>
        </div>
        {onGrip ? (
          <button className="icon-btn queue__grip" aria-label={t('Move')} onPointerDown={onGrip}>
            <GripVertical size={18} />
          </button>
        ) : (
          <span />
        )}
        <button className="icon-btn" aria-label={t('More')} onClick={(e) => menu(e)}>
          <MoreHorizontal size={18} />
        </button>
      </div>
    </div>
  );
}

/**
 * The song's cover, title and waveform show together: until its cover is drawn and its shape is in
 * (each usually ready ahead), at most a moment and a half.
 */
function useTogether(id: string | undefined, cover: string | undefined) {
  const wave = useQuery({ queryKey: ['wave', id], queryFn: () => api.wave(id!), enabled: Boolean(id), staleTime: Infinity, retry: false });
  const [drawn, setDrawn] = useState<string>();
  const [late, setLate] = useState<string>();
  useEffect(() => {
    if (!cover) return;
    const img = new Image();
    const done = () => setDrawn(cover);
    img.onload = img.onerror = done;
    img.src = cover;
    if (img.complete) done();
  }, [cover]);
  useEffect(() => {
    const timer = window.setTimeout(() => setLate(id), 1500);
    return () => window.clearTimeout(timer);
  }, [id]);
  return late === id || ((!cover || drawn === cover) && !wave.isPending);
}
