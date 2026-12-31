const GRID_X = [1, 2, 3, 4, 5, 6, 7, 8];
const GRID_Y = [2, 4, 6, 8, 10, 12, 14];
const HORIZON = 8.8;

/** A 9:16 stand-in for a missing start image: sky, ground, a horizon line and a grid, so a roll or a tilt reads. */
export function TestFrame() {
  return (
    <svg
      aria-hidden="true"
      className="block size-full"
      preserveAspectRatio="none"
      viewBox="0 0 9 16"
    >
      <rect className="fill-primary/15" height={HORIZON} width="9" />
      <rect
        className="fill-muted"
        height={16 - HORIZON}
        width="9"
        y={HORIZON}
      />
      {GRID_X.map((x) => (
        <line
          className="stroke-border"
          key={`x${x}`}
          strokeWidth="0.03"
          x1={x}
          x2={x}
          y1="0"
          y2="16"
        />
      ))}
      {GRID_Y.map((y) => (
        <line
          className="stroke-border"
          key={`y${y}`}
          strokeWidth="0.03"
          x1="0"
          x2="9"
          y1={y}
          y2={y}
        />
      ))}
      <line
        className="stroke-primary"
        strokeWidth="0.08"
        x1="0"
        x2="9"
        y1={HORIZON}
        y2={HORIZON}
      />
      <circle className="fill-primary" cx="4.5" cy={HORIZON} r="0.18" />
    </svg>
  );
}
