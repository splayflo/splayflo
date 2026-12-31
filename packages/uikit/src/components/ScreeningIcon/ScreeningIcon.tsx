import { SCREENING_GLYPHS, type ScreeningGlyph } from "./constants";

export function ScreeningIcon({
  className,
  name,
}: {
  className?: string;
  name: keyof typeof SCREENING_GLYPHS;
}) {
  const glyph: ScreeningGlyph = SCREENING_GLYPHS[name];
  const filled = glyph.style !== undefined;
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      focusable="false"
      height="24"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2.4"
      viewBox="0 0 24 24"
      width="24"
    >
      <path
        d={glyph.path}
        fill={filled ? "currentColor" : undefined}
        stroke={filled ? "none" : undefined}
      />
    </svg>
  );
}
