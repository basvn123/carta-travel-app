/* ─────────────────────────────────────────────────────────────────────────
   The app's mark as a tile (K1, G5; 2026-12-12): the Gate V in cream on a
   terracotta tile, the favicon (public/favicon.svg) drawn in the same square
   32 box at twice its size, so the error screen and the Costs summary show
   the same logo as the tab, the home screen and the opening screen. The V's
   tip is flat (15 to 17), as in the favicon, so it stays a V at 18 px. It
   replaces the house-style blaze (G1, 2026-11), the logo from before Viantra.
   ───────────────────────────────────────────────────────────────────────── */

const TILE_GATE_V = 'M6 28V15A10 10 0 0 1 26 15V28Z M10 28L15 17H17L22 28Z';

export default function Logo({ size = 28, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      role="img"
      aria-label="Viantra"
    >
      <rect width="32" height="32" rx="7" fill="var(--brand-mark)" />
      <path fill="var(--brand-cream)" fillRule="evenodd" d={TILE_GATE_V} />
    </svg>
  );
}
