import { useId } from 'react';
import { t } from '../i18n';

/**
 * A year's top songs: Tuna's fish wearing a little crown, rising through its bubbles, the year big
 * underneath. Each year has its own water colour, the same every time.
 */
export function TopSongsArt({ year }: { year: number }) {
  const id = useId().replace(/:/g, '');
  const hue = (year * 137) % 360;
  const label = t('Top songs').toUpperCase();
  return (
    <div className="cover cover--top">
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <defs>
          <linearGradient id={`w${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={`hsl(${hue} 62% 38%)`} />
            <stop offset="1" stopColor={`hsl(${(hue + 50) % 360} 70% 14%)`} />
          </linearGradient>
          <linearGradient id={`f${id}`} gradientUnits="userSpaceOnUse" x1="70" y1="50" x2="150" y2="120">
            <stop offset="0" stopColor="#f3ecff" />
            <stop offset="1" stopColor="#b39bff" />
          </linearGradient>
          <radialGradient id={`l${id}`} cx="0.75" cy="0.15" r="0.7">
            <stop offset="0" stopColor="#fff" stopOpacity="0.28" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="200" height="200" fill={`url(#w${id})`} />
        <rect width="200" height="200" fill={`url(#l${id})`} />
        {[
          [38, 150, 5],
          [52, 118, 3],
          [30, 96, 2.4],
          [170, 132, 3.6],
          [158, 162, 2.2],
          [178, 94, 1.8],
        ].map(([cx, cy, r]) => (
          <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} fill="none" stroke="#fff" strokeOpacity="0.45" strokeWidth="1.4" />
        ))}
        <g transform="translate(100 78) rotate(-14)">
          <path d="M-46 0 L-62 -13 L-62 13 Z" fill={`url(#f${id})`} stroke={`url(#f${id})`} strokeWidth="5" strokeLinejoin="round" />
          <ellipse cx="0" cy="0" rx="40" ry="27" fill={`url(#f${id})`} />
          <circle cx="16" cy="-7" r="6.5" fill="#1d1236" />
          <path d="M-14 -24 L-10 -46 L0 -33 L9 -50 L16 -33 L27 -44 L25 -22 Z" fill="#ffd25e" stroke="#ffd25e" strokeWidth="3" strokeLinejoin="round" />
        </g>
        <text x="16" y="34" fill="#fff" fillOpacity="0.85" fontSize="14" fontWeight="800" letterSpacing="2.2" textLength={label.length > 12 ? 168 : undefined} lengthAdjust="spacingAndGlyphs">
          {label}
        </text>
        <text x="14" y="184" fill="#fff" fontSize="58" fontWeight="900" letterSpacing="-2.5">
          {year}
        </text>
      </svg>
    </div>
  );
}
