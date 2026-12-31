import * as React from "react";
import { formatEditTime } from "./formatEditTime";

export const TimelineRuler = React.memo(function TimelineRuler({
  width,
  unit,
  fps,
}: {
  width: number;
  unit: number;
  fps: number;
}) {
  const step =
    [
      1 / fps,
      0.1,
      0.2,
      0.5,
      1,
      2,
      5,
      10,
      15,
      30,
      60,
      120,
      300,
      600,
      1800,
      3600,
    ].find((seconds) => seconds * fps * unit >= 84) ??
    Math.ceil(84 / (fps * unit));
  const spacing = unit * fps * step;
  const count = Math.ceil(width / spacing);
  return (
    <svg
      aria-hidden="true"
      className="block text-muted-foreground"
      height={30}
      width={width}
    >
      {Array.from({ length: count }, (_, i) => (
        <g key={String(i * step)} transform={`translate(${i * spacing},0)`}>
          {i * spacing + (step < 1 ? 68 : 46) <= width && (
            <text
              className="fill-current font-mono text-meta tabular-nums"
              x="4"
              y="13"
            >
              {formatEditTime(i * fps * step, fps, step < 1)}
            </text>
          )}
          <path className="stroke-current" d="M0 19v9" />
          {[1, 2, 3, 4].map((tick) => (
            <path
              className="stroke-current opacity-65"
              d={`M${(tick * spacing) / 5} 24v4`}
              key={tick}
            />
          ))}
        </g>
      ))}
    </svg>
  );
});
