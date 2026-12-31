/** Open center and dual contrast keep a target visible without covering its pixel. */
export function ImageTransitionPointMarker({
  x,
  y,
  radius,
  label,
  labelSide = "right",
  labelBelow = false,
}: {
  x: number;
  y: number;
  radius: number;
  label?: string;
  labelSide?: "left" | "right";
  labelBelow?: boolean;
}) {
  const r = radius;
  const inner = r * 0.52;
  const center = r * 0.14;
  const path = `M${-r} ${-inner}v${-r + inner}h${r - inner}M${inner} ${-r}h${r - inner}v${r - inner}M${r} ${inner}v${r - inner}h${-r + inner}M${-inner} ${r}h${-r + inner}v${-r + inner}M0 ${-center}l${center} ${center}l${-center} ${center}l${-center} ${-center}Z`;
  const fontSize = r * 0.66;
  const labelWidth = fontSize * ((label?.length ?? 0) * 0.62 + 1.2);
  const labelHeight = fontSize * 1.6;
  const labelX = labelSide === "left" ? -r * 0.6 - labelWidth : r * 0.6;
  const labelY = labelBelow ? r * 0.7 : -r * 0.7 - labelHeight;
  return (
    <g
      aria-hidden
      data-slot="image-transition-point-marker"
      transform={`translate(${x} ${y})`}
    >
      <path
        className="stroke-black/90"
        d={path}
        fill="none"
        strokeWidth={4}
        vectorEffect="non-scaling-stroke"
      />
      <path
        className="stroke-amber-300"
        d={path}
        fill="none"
        strokeWidth={1.5}
        vectorEffect="non-scaling-stroke"
      />
      {label && (
        <g>
          <rect
            className="fill-black/90 stroke-amber-300/70"
            height={labelHeight}
            rx={fontSize * 0.25}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
            width={labelWidth}
            x={labelX}
            y={labelY}
          />
          <text
            className="fill-amber-100 font-medium"
            dominantBaseline="central"
            fontSize={fontSize}
            x={labelX + fontSize * 0.6}
            y={labelY + labelHeight / 2}
          >
            {label}
          </text>
        </g>
      )}
    </g>
  );
}
