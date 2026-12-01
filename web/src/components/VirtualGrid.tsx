import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

const AROUND = 3;

/**
 * A grid of many cards (the library's albums and artists: thousands): only the rows on screen and a
 * few either side are drawn, with room kept above and below, so the page is as long as all of them and
 * scrolls the same. Rows are measured as they're drawn (their columns and height follow the window).
 */
export function VirtualGrid<T>({ items, keyOf, render }: { items: T[]; keyOf: (x: T) => string; render: (x: T) => ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [cols, setCols] = useState(4);
  const [pitch, setPitch] = useState(260);
  const [rows, setRows] = useState<[number, number]>([0, 6]);
  const total = Math.ceil(items.length / cols);

  useLayoutEffect(() => {
    const grid = box.current;
    if (!grid) return;
    let scroller: HTMLElement | null = grid.parentElement;
    while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
    let frame = 0;
    const update = () => {
      frame = 0;
      // Columns as the grid lays them out; a row from one row's top to the next's.
      const c = Math.max(1, getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length);
      const cards = grid.children;
      let p = pitch;
      if (cards.length > c) {
        const measured = cards[c].getBoundingClientRect().top - cards[0].getBoundingClientRect().top;
        if (measured > 40) p = measured;
      }
      if (c !== cols) setCols(c);
      if (Math.abs(p - pitch) > 0.5) setPitch(p);
      const top = grid.getBoundingClientRect().top - (scroller ? scroller.getBoundingClientRect().top : 0);
      const view = scroller?.clientHeight ?? window.innerHeight;
      const all = Math.ceil(items.length / c);
      const first = Math.max(0, Math.floor(-top / p) - AROUND);
      const last = Math.min(all, Math.ceil((view - top) / p) + AROUND);
      setRows((r) => (r[0] === first && r[1] === last ? r : [first, last]));
    };
    const soon = () => void (frame ||= requestAnimationFrame(update));
    update();
    (scroller ?? window).addEventListener('scroll', soon, { passive: true });
    const ro = new ResizeObserver(soon);
    ro.observe(grid);
    return () => {
      cancelAnimationFrame(frame);
      (scroller ?? window).removeEventListener('scroll', soon);
      ro.disconnect();
    };
  }, [items.length, cols, pitch]);

  const [a, b] = rows;
  return (
    <div className="grid grid--virtual" ref={box} style={{ paddingTop: a * pitch, paddingBottom: Math.max(0, total - b) * pitch }}>
      {items.slice(a * cols, b * cols).map((x) => (
        <Fragment key={keyOf(x)}>{render(x)}</Fragment>
      ))}
    </div>
  );
}
