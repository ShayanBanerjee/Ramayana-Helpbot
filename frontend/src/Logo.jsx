import React, { useId } from "react";
import MARK from "./mark.json";

/**
 * The Grantha mark: a lotus opening out of a book, with a lamp's flame for its heart. The book is
 * the grantha, the lotus what unfolds from reading it, the flame the understanding.
 *
 * Always drawn whole, in gold on its own dark red tile, so it looks the same on every surface and in
 * both themes. The lamp lights the tile from within, and a fine gold rim closes it. Under 30px it switches to a simpler cut with one pair of petals. The shapes live in
 * mark.json; favicon.svg, icon-*.png, apple-touch-icon.png, share.jpg and the #boot splash in
 * index.html are copies, so change them together.
 */
const GOLD = "#f3c974";
const DEEP = "#d99a3f";
const PALE = "#fff0cc";

export default function Logo({ size = 40, className = "", tile = true }) {
  const id = useId().replace(/:/g, "");
  const m = size < 30 ? MARK.small : MARK.full;
  const cut = (d) => <path key={d} d={d} stroke="#000" strokeWidth={m.gap * 2} strokeLinejoin="round" />;
  const mask = (name, shapes) => (
    <mask id={id + name} maskUnits="userSpaceOnUse" x="-4" y="-4" width="56" height="56">
      <path d="M-4-4h56v56h-56z" fill="#fff" />
      {shapes.map(cut)}
    </mask>
  );
  const scale = !tile ? 1 : size < 30 ? 0.86 : 0.8;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className={`logo ${className}`} role="img" aria-label="Grantha">
      <defs>
        <radialGradient id={`${id}t`} cx=".5" cy=".3" r=".85">
          <stop offset="0" stopColor="#953a1f" />
          <stop offset="1" stopColor="#3a110a" />
        </radialGradient>
        <radialGradient id={`${id}g`}>
          <stop offset="0" stopColor="#ffc766" stopOpacity=".62" />
          <stop offset="1" stopColor="#ffc766" stopOpacity="0" />
        </radialGradient>
        {mask("a", [m.heart])}
        {mask("b", [m.heart, ...m.inner])}
      </defs>
      {tile && (
        <>
          <rect width="48" height="48" rx="11.5" fill={`url(#${id}t)`} />
          <circle cx="24" cy="20" r="19" fill={`url(#${id}g)`} />
          <rect x=".9" y=".9" width="46.2" height="46.2" rx="10.7" fill="none" stroke={GOLD} strokeOpacity=".42" strokeWidth=".7" />
        </>
      )}
      <g transform={`translate(24 24) scale(${scale}) translate(-24 -23.4)`}>
        <g mask={`url(#${id}b)`}>{m.outer.map((d) => <path key={d} d={d} fill={DEEP} />)}</g>
        <g mask={`url(#${id}a)`}>{m.inner.map((d) => <path key={d} d={d} fill={GOLD} />)}</g>
        <path className="logoFlame" d={m.heart + m.flame} fill={PALE} fillRule="evenodd" />
        {m.book.map((d) => <path key={d} d={d} fill={GOLD} />)}
      </g>
    </svg>
  );
}

/** The mark with the name beside it. The one way to write the brand. */
export function Brand({ size = 40, children }) {
  return (
    <span className="brandLockup">
      <Logo size={size} />
      <span className="brandWords">
        <span className="brandName">
          Grantha <span className="brandDeva" lang="sa">ग्रन्थ</span>
        </span>
        {children && <span className="brandLine">{children}</span>}
      </span>
    </span>
  );
}
