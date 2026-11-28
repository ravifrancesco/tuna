import { t } from '../i18n';

/** A small fish facing along its circle: body, tail and size. */
const Fish = ({ angle, radius, size }: { angle: number; radius: number; size: number }) => (
  <g transform={`rotate(${angle}) translate(${radius} 0) rotate(90) scale(${size})`}>
    <path d="M-8 0 L-12 -3 L-12 3 Z" />
    <ellipse rx="8" ry="5" />
  </g>
);

const OUTER = Array.from({ length: 9 }, (_, i) => i * 40);
const INNER = Array.from({ length: 4 }, (_, i) => 20 + i * 90);

/**
 * A year's top songs: a school of fish circling the one that played most (gold), the year big
 * beneath, clear of them. Each year has its own water, the same every time.
 */
export function TopSongsArt({ year }: { year: number }) {
  const hue = (year * 137) % 360;
  const label = t('Top songs').toUpperCase();
  return (
    <div className="cover cover--top">
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <rect width="200" height="200" fill={`hsl(${hue} 55% 14%)`} />
        <g transform="translate(100 70)">
          <g fill={`hsl(${hue} 48% 46%)`}>
            {OUTER.map((a) => (
              <Fish key={a} angle={a} radius={50} size={1} />
            ))}
          </g>
          <g fill={`hsl(${hue} 60% 70%)`} fillOpacity="0.85">
            {INNER.map((a) => (
              <Fish key={a} angle={a} radius={31} size={0.75} />
            ))}
          </g>
          <path d="M-18 0 L-26 -6.5 L-26 6.5 Z" fill="#ffd25e" stroke="#ffd25e" strokeWidth="3" strokeLinejoin="round" />
          <ellipse rx="17" ry="11" fill="#ffd25e" />
          <circle cx="7" cy="-3" r="2.8" fill="#3a2600" />
        </g>
        <text x="100" y="176" textAnchor="middle" fill="#fff" fontSize="44" fontWeight="900" letterSpacing="-1.5">
          {year}
        </text>
        <text x="100" y="192" textAnchor="middle" fill={`hsl(${hue} 60% 70%)`} fontSize="9" fontWeight="800" letterSpacing="2.4" textLength={label.length > 22 ? 176 : undefined} lengthAdjust="spacingAndGlyphs">
          {label}
        </text>
      </svg>
    </div>
  );
}
