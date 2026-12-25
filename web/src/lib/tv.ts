import { isTV } from './native';

/**
 * TVs (Android TV, Samsung): the remote's arrows move between whatever can be pressed, OK presses
 * it, Back goes back. Music plays in a player of its own (components/TvPlayer.tsx).
 */

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
/** Not stops for the remote: the sidebar's edge, and what a song's row has twice (its title plays it, its menu leads to the rest). */
const SKIP = '.resizer, .track__n .icon-btn, .track__artist a, .track__album a, .catch__title';

type Direction = 'left' | 'right' | 'up' | 'down';
const KEYS: Record<string, Direction> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };

function visible(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return false;
  const style = getComputedStyle(el);
  return style.visibility !== 'hidden' && style.display !== 'none';
}

/** An open menu, sheet or the player: the one on top. */
const layer = () => [...document.querySelectorAll<HTMLElement>('[data-layer="top"]')].pop();
const candidates = (within: ParentNode) => [...within.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !el.matches(SKIP) && visible(el));

/** Going up and down keeps to the column it started in, however wide the things on the way are. */
let column: { el: Element; x: number } | undefined;
/** What last had focus on the page itself (not the sidebar, nor a menu over it). */
let lastOnPage: HTMLElement | undefined;
/** What it was in: a Get that turns into "Looking" is another element in the same place. */
let lastIn: HTMLElement | undefined;
let lastAnywhere: HTMLElement | undefined;

/**
 * The next thing in a direction. Left and right stay in the row. Up and down go to the nearest
 * row, to what's closest to the column there (a short row isn't skipped for a longer one below).
 */
function best(from: DOMRect, dir: Direction, list: HTMLElement[], current: Element, x: number) {
  const cx = from.left + from.width / 2;
  const cy = from.top + from.height / 2;
  let winner: HTMLElement | undefined;
  let score = Infinity;
  for (const el of list) {
    if (el === current || el.contains(current) || current.contains(el)) continue;
    const r = el.getBoundingClientRect();
    const ex = r.left + r.width / 2;
    const ey = r.top + r.height / 2;
    let s: number;
    if (dir === 'left' || dir === 'right') {
      const along = dir === 'right' ? r.left - from.right : from.left - r.right;
      if ((dir === 'right' ? ex <= cx : ex >= cx) || along < -from.width / 2) continue;
      const shared = Math.min(r.bottom, from.bottom) - Math.max(r.top, from.top);
      if (shared < Math.min(r.height, from.height) * 0.3) continue;
      s = Math.max(0, along) + Math.abs(ey - cy) * 0.2;
    } else {
      const along = dir === 'down' ? r.top - from.bottom : from.top - r.bottom;
      if ((dir === 'down' ? ey <= cy : ey >= cy) || along < -from.height / 2) continue;
      const aside = Math.max(0, r.left - x, x - r.right);
      // A row's "see all", off to the side, isn't a row of its own.
      s = Math.max(0, along) + Math.min(aside, el.matches('.row__head a') ? 160 : 20) + Math.abs(ex - x) * 0.02;
    }
    if (s < score) {
      score = s;
      winner = el;
    }
  }
  return winner;
}

/** Where the page is going, while it's still scrolling there: the next press counts from that. */
let scrolling: { top: number; until: number } | undefined;

function focusEl(el: HTMLElement) {
  el.focus({ preventScroll: true });
  const main = el.closest<HTMLElement>('.main');
  if (!main) return el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  // A row that goes sideways: far enough to see what's next to it too.
  const row = el.closest<HTMLElement>('.row__scroll');
  if (row) {
    const box = row.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    if (r.left < box.left + 48) row.scrollBy({ left: r.left - box.left - 48, behavior: 'smooth' });
    else if (r.right > box.right - 48) row.scrollBy({ left: r.right - box.right + 48, behavior: 'smooth' });
  }
  const r = el.getBoundingClientRect();
  const height = main.clientHeight;
  const now = scrolling && Date.now() < scrolling.until ? scrolling.top : main.scrollTop;
  const top = r.top - main.getBoundingClientRect().top + main.scrollTop;
  let to = now;
  // What fits on the first screen shows the page from its top; anything else comes in with room round it.
  if (top + r.height < height - 40) to = 0;
  else if (r.height > 120 && (top - now < 60 || top + r.height - now > height - 60)) to = top + r.height / 2 - height / 2;
  else if (top - now < 140) to = top - 140;
  else if (top + r.height - now > height - 140) to = top + r.height - height + 140;
  to = Math.max(0, Math.min(to, main.scrollHeight - height));
  if (Math.abs(to - now) < 1) return;
  scrolling = { top: to, until: Date.now() + 600 };
  main.scrollTo({ top: to, behavior: 'smooth' });
}

/** The first thing to press on the page: its big Play (Get, for what isn't in the library; or Today's catch), a cover on its first screen, or its first control. */
function firstOnPage(): HTMLElement | undefined {
  const main = document.querySelector<HTMLElement>('.main');
  if (!main) return undefined;
  const list = candidates(main);
  return list.find((el) => el.matches('.play-btn--big, .actions .get, .catch__stage')) ?? list.find((el) => el.matches('.card') && el.getBoundingClientRect().top < window.innerHeight - 200) ?? list.find((el) => !el.closest('.home-head')) ?? list[0];
}

function move(dir: Direction) {
  const on = layer();
  const from = document.activeElement as HTMLElement | null;
  const side = from?.closest<HTMLElement>('.side');
  // The page and the sidebar each keep to themselves: only the one you're in is measured.
  const all = candidates(on ?? side ?? from?.closest('.main') ?? document);
  if (!from || from === document.body || !all.includes(from)) return void settle(true);
  const r = from.getBoundingClientRect();
  const across = dir === 'left' || dir === 'right';
  const x = !across && column?.el === from ? column.x : r.left + r.width / 2;
  let next: HTMLElement | undefined;
  if (on) next = best(r, dir, all, from, x);
  else {
    // Left from the page's edge goes to the sidebar, at the page you're on; right comes back to where you were.
    next = side && dir === 'right' ? undefined : best(r, dir, all, from, x);
    if (!next && side && dir === 'right') next = lastOnPage?.isConnected && visible(lastOnPage) ? lastOnPage : firstOnPage();
    if (!next && !side && dir === 'left') {
      const bar = candidates(document.querySelector('.side') ?? document);
      next = bar.find((el) => el.matches('.active')) ?? bar[0];
    }
  }
  if (!next) return;
  // Off the column (a shorter row): it carries on from there.
  const to = next.getBoundingClientRect();
  column = across || x < to.left - 24 || x > to.right + 24 ? undefined : { el: next, x };
  focusEl(next);
}

// ---------- Focus across pages ----------

const describe = (el: Element) => `${el.tagName}|${el.getAttribute('href') ?? ''}|${el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 60) ?? ''}`;
/** What had focus on each page, to come back to. */
const remembered = new Map<string, string>();
let page = '';
let opened = 0;

/** A page opened (its history key): focus goes to where it was there, or to the page's first control. */
export function tvPage(key: string) {
  if (!isTV) return;
  page = key;
  opened = Date.now();
  lastOnPage = undefined;
  lastIn = undefined;
  column = undefined;
  scrolling = undefined;
  // From the sidebar: into the page (Search puts the cursor in its field itself).
  const a = document.activeElement as HTMLElement | null;
  if (a?.closest('.side')) a.blur();
}

/** Nothing has focus (a page just opened, what had it went away, a sheet came up): somewhere sensible gets it. */
function settle(now = false) {
  const on = layer();
  const a = document.activeElement;
  if (a && a !== document.body && (!on || on.contains(a))) return;
  if (on) return candidates(on)[0]?.focus({ preventScroll: true });
  if (lastAnywhere?.isConnected && lastAnywhere.closest('.side') && Date.now() - opened > 3000) return lastAnywhere.focus({ preventScroll: true });
  if (lastOnPage?.isConnected && visible(lastOnPage)) return lastOnPage.focus({ preventScroll: true });
  const instead = lastIn?.isConnected ? candidates(lastIn)[0] : undefined;
  if (instead) return focusEl(instead);
  const main = document.querySelector<HTMLElement>('.main');
  const wanted = remembered.get(page);
  const again = wanted && main ? candidates(main).find((el) => describe(el) === wanted) : undefined;
  if (again) return focusEl(again);
  // Coming back to a page, what was there gets a moment to load.
  if (wanted && !now && Date.now() - opened < 1500) return;
  const first = firstOnPage() ?? (now ? candidates(document)[0] : undefined);
  if (first) focusEl(first);
}

/** Opens the full-screen player (TVs). */
export const openTvPlayer = () => void (isTV && window.dispatchEvent(new Event('tuna:player')));

export function startTV() {
  if (!isTV) return;
  document.documentElement.classList.add('tv');
  // TVs that lay pages out 1920 px wide (Samsung's, LG's): everything a size up, for the sofa.
  if (window.innerWidth >= 1800) {
    document.querySelector('meta[name="viewport"]')?.setAttribute('content', 'width=1280, viewport-fit=cover');
    requestAnimationFrame(() => {
      if (window.innerWidth >= 1800) document.documentElement.style.setProperty('zoom', String(window.innerWidth / 1280));
    });
  }
  window.addEventListener('keydown', (e) => {
    // Its own (see Back, below).
    if (!e.isTrusted) return;
    const a = e.target as HTMLElement;
    const typing = Boolean(a?.matches?.('input:not([type="range"]), textarea'));
    const dir = KEYS[e.key];
    if (dir) {
      if ((dir === 'left' || dir === 'right') && a?.matches?.('input[type="range"]')) return;
      // Left and right move the cursor in a text field, until it's at the end.
      if (typing && (dir === 'left' || dir === 'right')) {
        const field = a as HTMLInputElement;
        if (field.selectionStart !== (dir === 'left' ? 0 : field.value.length)) return;
      }
      e.preventDefault();
      return move(dir);
    }
    // Back: Escape, Backspace (Android TV), 10009 (Samsung).
    if (e.key !== 'Escape' && e.keyCode !== 10009 && !(e.key === 'Backspace' && !typing)) return;
    const on = layer();
    if (on) {
      e.preventDefault();
      const close = on.querySelector<HTMLElement>('[data-close]');
      if (close) close.click();
      // Menus and sheets close on Escape; the remote's Back isn't one.
      else if (e.key !== 'Escape') window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    } else if (history.length > 1) {
      e.preventDefault();
      history.back();
    }
  });
  document.addEventListener('focusin', (e) => {
    const el = e.target as HTMLElement;
    if (el.closest('[data-layer="top"]')) return;
    lastAnywhere = el;
    if (!el.closest('.main')) return;
    lastOnPage = el;
    lastIn = el.parentElement ?? undefined;
    remembered.set(page, describe(el));
  });
  window.setInterval(() => settle(), 200);
  // Samsung's media keys.
  window.addEventListener('keydown', (e) => {
    const map: Record<number, string> = { 10252: 'toggle', 415: 'play', 19: 'pause', 417: 'next', 412: 'previous' };
    if (map[e.keyCode]) window.dispatchEvent(new CustomEvent('tuna:media', { detail: map[e.keyCode] }));
  });
}
