import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Play } from 'lucide-react';
import type { Album, Mix, NetItem, ReefArtist, WorldAlbum } from '@tuna/shared';
import { api } from '../api';
import { t } from '../i18n';
import { deviceId } from '../lib/devices';
import { follow, usePlayer, type Source } from '../lib/player';
import { coverUrl } from '../lib/session';
import { useTint } from '../lib/tint';
import { isTV } from '../lib/native';
import { openTvPlayer } from '../lib/tv';
import { AlbumCard, MixCard, playMix, playPlaylist, WorldAlbumCard } from './Cards';
import { DownloadedWhole } from './DownloadButton';
import { Cover, LikedCover, MixArt } from './ui';

/** A Home section: a title, then its content (no rows that scroll sideways). */
export function HomeSection({ title, extra, children }: { title: string; extra?: ReactNode; children: ReactNode }) {
  return (
    <section className="home-sec">
      <div className="row__head">
        <h2>{title}</h2>
        {extra}
      </div>
      {children}
    </section>
  );
}

const mixLink = (m: Mix) => (m.playlistId ? `/playlist/${m.playlistId}` : `/mix/${encodeURIComponent(m.id)}`);
const playIt = (m: Mix) => void (m.playlistId ? playPlaylist({ id: m.playlistId, name: m.title }) : playMix(m));

// ---- Today's catch: the mixes on a curve --------------------------------------------------------------

const HINTS = 'tuna.catchHints';
const reduceMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The mixes made for someone as covers on a curve, in the tinted box: the one in the middle, its
 * neighbours leaning in at the sides. It goes round (after the last, the first again, so there are
 * covers on both sides; with fewer than three, it just stops at the ends). It follows the finger the
 * whole way (each cover's lean, size and light from where it is, not in steps), a flick goes further,
 * it settles on a soft spring, and the page still scrolls up and down. Tap a side cover to bring it to
 * the middle, the middle one to open it. The first few times, it drifts once to show there's more.
 */
export function CatchFlow({ mixes, title }: { mixes: Mix[]; title: string }) {
  const navigate = useNavigate();
  const stage = useRef<HTMLDivElement>(null);
  const cards = useRef<(HTMLDivElement | null)[]>([]);
  const pos = useRef(0);
  const raf = useRef(0);
  const touched = useRef(false);
  const moved = useRef(false);
  const [at, setAt] = useState(0);
  const n = mixes.length;
  const loops = n >= 3;
  // How far a cover is from the middle, the short way round.
  const wrap = useCallback((o: number) => (n >= 3 ? ((((o + n / 2) % n) + n) % n) - n / 2 : o), [n]);
  const mix = mixes[Math.min(at, n - 1)];
  const tint = useTint(mix?.covers[0]);

  const gap = () => (cards.current[0]?.offsetWidth ?? 200) * 0.6;
  const apply = useCallback((p: number) => {
    const g = gap();
    const flat = reduceMotion();
    cards.current.forEach((el, k) => {
      if (!el) return;
      const o = wrap(k - p);
      const a = Math.abs(o);
      const s = Math.sign(o);
      const near = Math.min(a, 1);
      // Beyond the neighbours the covers bunch up, so a few show without going off the box.
      const x = s * (near * g + Math.max(a - 1, 0) * g * 0.42);
      el.style.transform = flat ? `translate3d(${x}px,0,0) scale(${1 - near * 0.16})` : `translate3d(${x}px,0,${-near * 70}px) rotateY(${-s * near * 38}deg) scale(${1 - near * 0.14})`;
      el.style.zIndex = String(100 - Math.round(a * 10));
      el.style.filter = `brightness(${1 - near * 0.4})`;
      // Round the back, where a cover goes from one side to the other, it has faded away.
      const seam = n >= 3 ? Math.max(0, Math.min(1, (n / 2 - a) / 0.6)) : 1;
      const shown = a > 2.7 ? 0 : seam;
      el.style.opacity = String(shown);
      el.style.visibility = a > 3 || shown === 0 ? 'hidden' : '';
    });
  }, [n, wrap]);

  /** Moves to `target` on a spring (from `velocity`, in covers a second). */
  const spring = useCallback(
    (target: number, velocity = 0, done?: () => void) => {
      cancelAnimationFrame(raf.current);
      if (reduceMotion()) {
        pos.current = target;
        apply(target);
        return done?.();
      }
      let x = pos.current;
      let v = velocity;
      let last = performance.now();
      const k = 210;
      const c = 2 * Math.sqrt(k) * 0.92;
      const step = (now: number) => {
        const dt = Math.min(0.032, (now - last) / 1000);
        last = now;
        v += (-k * (x - target) - c * v) * dt;
        x += v * dt;
        if (Math.abs(x - target) < 0.001 && Math.abs(v) < 0.01) x = target;
        pos.current = x;
        apply(x);
        if (x !== target) raf.current = requestAnimationFrame(step);
        else done?.();
      };
      raf.current = requestAnimationFrame(step);
    },
    [apply],
  );

  const go = useCallback(
    (target: number, velocity = 0) => {
      const to = loops ? target : Math.max(0, Math.min(n - 1, target));
      setAt(loops ? ((to % n) + n) % n : to);
      // Settled, it's put back between 0 and n (the same place, round the loop).
      spring(to, velocity, () => loops && (pos.current = ((pos.current % n) + n) % n));
    },
    [n, loops, spring],
  );

  // Back in range when the mixes change (a new day); laid out again when the width changes.
  useLayoutEffect(() => {
    pos.current = loops ? ((pos.current % n) + n) % n : Math.min(pos.current, Math.max(0, n - 1));
    setAt(loops ? ((Math.round(pos.current) % n) + n) % n : Math.round(pos.current));
    apply(pos.current);
  }, [n, loops, apply]);
  useEffect(() => {
    const ro = new ResizeObserver(() => apply(pos.current));
    if (stage.current) ro.observe(stage.current);
    return () => ro.disconnect();
  }, [apply]);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  // The first few times: a drift towards the next and back, once.
  useEffect(() => {
    if (n < 2 || reduceMotion()) return;
    let shown = 0;
    try {
      shown = Number(localStorage.getItem(HINTS) ?? 0);
      if (shown >= 3) return;
      localStorage.setItem(HINTS, String(shown + 1));
    } catch {
      /* private browsing: once a visit */
    }
    const timer = window.setTimeout(() => {
      if (touched.current) return;
      spring(0.34, 0, () => window.setTimeout(() => !touched.current && spring(0), 120));
    }, 900);
    return () => window.clearTimeout(timer);
  }, [n, spring]);

  // Dragging: sideways only (up and down scrolls the page), from where it is (even mid-spring).
  const drag = useRef<{ x: number; y: number; from: number; on: boolean; id: number; trail: { t: number; x: number }[] } | null>(null);
  const down = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    touched.current = true;
    moved.current = false;
    drag.current = { x: e.clientX, y: e.clientY, from: pos.current, on: false, id: e.pointerId, trail: [{ t: e.timeStamp, x: e.clientX }] };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.on) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      if (Math.abs(dy) > Math.abs(dx)) return void (drag.current = null);
      d.on = true;
      cancelAnimationFrame(raf.current);
      d.from = pos.current;
      d.x = e.clientX;
      stage.current?.setPointerCapture(d.id);
    }
    let p = d.from - (e.clientX - d.x) / gap();
    // Without a loop, past either end it gives, less and less.
    if (!loops && p < 0) p *= 0.3;
    else if (!loops && p > n - 1) p = n - 1 + (p - (n - 1)) * 0.3;
    pos.current = p;
    apply(p);
    d.trail.push({ t: e.timeStamp, x: e.clientX });
    while (d.trail.length > 2 && e.timeStamp - d.trail[0].t > 100) d.trail.shift();
  };
  const up = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d?.on) return;
    moved.current = true;
    const first = d.trail[0];
    const pxPerSec = ((e.clientX - first.x) / Math.max(16, e.timeStamp - first.t)) * 1000;
    const v = -pxPerSec / gap();
    // Where the flick would carry it, at most two covers on.
    const near = Math.round(pos.current);
    const target = Math.max(near - 2, Math.min(near + 2, Math.round(pos.current + v * 0.2)));
    go(target, v);
  };
  const tap = (k: number) => {
    if (moved.current) return void (moved.current = false);
    touched.current = true;
    const here = Math.round(pos.current);
    if (k !== at) go(loops ? here + wrap(k - here) : k);
    else navigate(mixLink(mixes[k]));
  };

  if (!mix) return null;
  return (
    <section className="catch" style={{ '--tint': tint } as React.CSSProperties}>
      <div
        className="catch__stage"
        ref={stage}
        role="group"
        aria-roledescription={t('Carousel')}
        aria-label={title}
        tabIndex={0}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={(e) => {
          // On a TV the arrows turn it, and left from the first one goes on to the menu.
          if (isTV && (e.key === 'ArrowRight' || (e.key === 'ArrowLeft' && at > 0))) (e.preventDefault(), e.stopPropagation());
          else if (isTV && e.key === 'ArrowLeft') return;
          if (e.key === 'ArrowRight') (touched.current = true), go(Math.round(pos.current) + 1);
          else if (e.key === 'ArrowLeft') (touched.current = true), go(Math.round(pos.current) - 1);
          else if (e.key === 'Enter') navigate(mixLink(mix));
        }}
      >
        {mixes.map((m, k) => (
          <div key={m.id} className="catch__card" ref={(el) => void (cards.current[k] = el)} onClick={() => tap(k)} aria-label={m.title} aria-current={k === at || undefined}>
            <MixArt mix={m} size={500} />
          </div>
        ))}
      </div>
      {n > 1 && (
        <div className="catch__dots" aria-hidden>
          {mixes.map((m, k) => (
            <i key={m.id} className={k === at ? 'on' : undefined} />
          ))}
        </div>
      )}
      <div className="catch__text">
        <div className="hero-feature__label">{title}</div>
        <Link to={mixLink(mix)} className="catch__title">
          {mix.title}
        </Link>
        {mix.subtitle && <div className="hero-feature__sub">{mix.subtitle}</div>}
        <div className="hero-feature__actions">
          <button className="btn btn--light" onClick={() => playIt(mix)}>
            <Play size={18} fill="currentColor" /> {t('Play')}
          </button>
          <Link to={mixLink(mix)} className="btn btn--glass">
            {t('Open')}
          </Link>
        </div>
      </div>
    </section>
  );
}

// ---- In your net ------------------------------------------------------------------------------------

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Where someone left off (on any device), unless it's what's loaded here already. */
function PickUp() {
  const last = useQuery({ queryKey: ['last-played'], queryFn: api.lastPlayed, staleTime: 15_000 });
  const here = usePlayer((s) => s.queue[s.index]?.id);
  const l = last.data;
  const song = l?.queue[l.index];
  if (!l || !song || song.id === here) return null;
  const where = l.device !== deviceId && l.deviceName ? t('Paused at {time} on {device}', { time: clock(l.position), device: l.deviceName }) : t('Paused at {time}', { time: clock(l.position) });
  const share = song.duration ? Math.min(100, (l.position / song.duration) * 100) : 0;
  return (
    <button className="net__item" onClick={() => (follow(l.queue, l.index, l.position, true, l.source as Source), openTvPlayer())}>
      <Cover cover={song.cover} size={100} />
      <span className="net__text">
        <b>{song.title}</b>
        <small>
          {song.artist} · {where}
        </small>
        <span className="net__bar">
          <span style={{ width: `${share}%` }} />
        </span>
      </span>
    </button>
  );
}

function netLink(i: NetItem) {
  if (i.kind === 'liked') return '/liked';
  if (i.kind === 'playlist') return `/playlist/${i.id}`;
  if (i.kind === 'album') return `/album/${i.id}`;
  return `/mix/${encodeURIComponent(i.id)}`;
}

/** In your net: where someone left off, Liked songs, and what they played from lately, each with one fact. */
export function Net({ title, items }: { title: string; items: NetItem[] }) {
  return (
    <HomeSection title={title}>
      <div className="net">
        <PickUp />
        {items.map((i) => (
          <Link key={`${i.kind}:${i.id}`} className="net__item" to={netLink(i)}>
            {i.kind === 'liked' ? <LikedCover /> : i.kind === 'mix' || i.top ? <MixArt mix={{ id: i.id, covers: i.covers ?? [], top: i.top }} size={100} /> : <Cover cover={i.cover} size={100} />}
            <span className="net__text">
              <b>{i.title}</b>
              <small>
                {i.download && <DownloadedWhole id={i.download} />}
                {i.subtitle}
              </small>
            </span>
          </Link>
        ))}
      </div>
    </HomeSection>
  );
}

// ---- New for you --------------------------------------------------------------------------------------

/** New in the library and suggested, side by side: two of each where there are (four of one otherwise). */
export function NewForYou({ title, newest, discover }: { title: string; newest: Album[]; discover: WorldAlbum[] }) {
  const d = discover.slice(0, Math.max(2, 4 - newest.length));
  const a = newest.slice(0, 4 - d.length);
  if (!a.length && !d.length) return null;
  return (
    <HomeSection title={title}>
      <div className="home-grid home-grid--four">
        {a.map((x) => (
          <AlbumCard key={x.id} album={x} sub={x.artist} />
        ))}
        {d.map((x) => (
          <WorldAlbumCard key={x.mbid} album={x} />
        ))}
      </div>
    </HomeSection>
  );
}

// ---- The reef -----------------------------------------------------------------------------------------

const spent = (s: number) => (s >= 3600 ? t('{n} h', { n: String(Math.round(s / 3600)) }) : t('{n} min', { n: String(Math.max(1, Math.round(s / 60))) }));

/**
 * Someone's artists as bubbles, each one's area by the time they listened this month: packed from the
 * top, the biggest first. They bob gently for ten seconds or so as the reef comes on screen, then keep
 * still (a page that keeps moving keeps the screen busy). Tap one for the artist.
 */
export function Reef({ title, artists }: { title: string; artists: ReefArtist[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [alive, setAlive] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let timer = 0;
    const io = new IntersectionObserver(([seen]) => {
      if (!seen?.isIntersecting || timer) return;
      setAlive(true);
      timer = window.setTimeout(() => {
        setAlive(false);
        timer = 0;
      }, 10_500);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      window.clearTimeout(timer);
    };
  }, []);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const most = Math.max(1, ...artists.map((a) => a.seconds));
  const rMax = Math.min(84, width * 0.2);
  const placed: Array<ReefArtist & { x: number; y: number; r: number }> = [];
  if (width > 0) {
    for (const a of artists) {
      const r = Math.max(rMax * 0.3, rMax * Math.sqrt(a.seconds / most));
      let spot: { x: number; y: number } | undefined;
      for (let y = r; !spot && y < 2000; y += 3)
        for (let x = r; x <= width - r; x += 3)
          if (placed.every((p) => Math.hypot(p.x - x, p.y - y) >= p.r + r + 6)) {
            spot = { x, y };
            break;
          }
      if (spot) placed.push({ ...a, ...spot, r });
    }
  }
  const height = Math.max(0, ...placed.map((p) => p.y + p.r)) + 8;
  return (
    <HomeSection title={title} extra={<span className="home-sec__note">{t('Time listened this month')}</span>}>
      <div className={`reef ${alive ? 'reef--alive' : ''}`} ref={box} style={{ height }}>
        {placed.map((p, k) => (
          <Link
            key={p.id}
            to={`/artist/${p.id}`}
            className="reef__fish"
            aria-label={`${p.name}, ${spent(p.seconds)}`}
            style={{ left: p.x - p.r, top: p.y - p.r, width: p.r * 2, height: p.r * 2, animationDelay: `${-k * 0.8}s`, backgroundImage: p.cover ? `url("${coverUrl(p.cover, Math.round(p.r * 4))}")` : undefined }}
          >
            {p.r >= 40 ? (
              <>
                <b>{p.name}</b>
                <small>{spent(p.seconds)}</small>
              </>
            ) : p.r >= 28 ? (
              <small>{spent(p.seconds)}</small>
            ) : null}
          </Link>
        ))}
      </div>
    </HomeSection>
  );
}

// ---- Your years, Something different ------------------------------------------------------------------

export function Years({ title, years }: { title: string; years: Mix[] }) {
  return (
    <HomeSection title={title}>
      <div className="home-grid home-grid--three">
        {years.map((m) => (
          <MixCard key={m.id} mix={m} />
        ))}
      </div>
    </HomeSection>
  );
}

export function Different({ title, albums }: { title: string; albums: Album[] }) {
  return (
    <HomeSection title={title}>
      <div className="home-grid home-grid--three">
        {albums.map((a) => (
          <AlbumCard key={a.id} album={a} />
        ))}
      </div>
    </HomeSection>
  );
}
