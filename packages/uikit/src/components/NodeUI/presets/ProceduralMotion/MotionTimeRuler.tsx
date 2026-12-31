import { type Ref, useRef } from "react";

export function MotionTimeRuler({
  duration,
  ref,
  time,
  onSeek,
}: {
  duration: number;
  ref?: Ref<HTMLDivElement>;
  time: number;
  onSeek: (next: number) => void;
}) {
  const scrubbing = useRef<number | null>(null);
  const at = (element: HTMLDivElement, x: number) => {
    const box = element.getBoundingClientRect();
    if (box.width) {
      const next = (duration * (x - box.left)) / box.width;
      onSeek(Math.max(0, Math.min(duration, Math.round(30 * next) / 30)));
    }
  };
  return (
    <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-center border-border border-y sm:grid-cols-[10rem_minmax(0,1fr)]">
      <span className="px-2 text-meta text-muted-foreground">Playhead</span>
      <div
        aria-label="Time ruler"
        aria-valuemax={duration}
        aria-valuemin={0}
        aria-valuenow={time}
        aria-valuetext={`${time.toFixed(3)} seconds`}
        className="relative h-12 cursor-grab touch-none select-none border-border border-l bg-muted/30 outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
        onKeyDown={(event) => {
          const keys: Record<string, number> = {
            Home: 0,
            End: duration,
            ArrowLeft: time - (event.shiftKey ? 1 : 1 / 30),
            ArrowRight: time + (event.shiftKey ? 1 : 1 / 30),
          };
          const next = keys[event.key];
          if (next !== undefined) {
            event.preventDefault();
            onSeek(Math.min(duration, Math.max(0, next)));
          }
        }}
        onLostPointerCapture={() => {
          scrubbing.current = null;
        }}
        onPointerCancel={() => {
          scrubbing.current = null;
        }}
        onPointerDown={(event) => {
          if (event.button !== 0 || scrubbing.current !== null) {
            return;
          }
          scrubbing.current = event.pointerId;
          event.currentTarget.focus({ preventScroll: true });
          event.currentTarget.setPointerCapture?.(event.pointerId);
          at(event.currentTarget, event.clientX);
        }}
        onPointerMove={(event) => {
          if (scrubbing.current === event.pointerId) {
            at(event.currentTarget, event.clientX);
          }
        }}
        onPointerUp={(event) => {
          if (scrubbing.current !== event.pointerId) {
            return;
          }
          at(event.currentTarget, event.clientX);
          scrubbing.current = null;
        }}
        ref={ref}
        role="slider"
        tabIndex={0}
        title="Drag anywhere to scrub. Use the arrow keys to step one frame."
      >
        <svg
          aria-hidden="true"
          className="pointer-events-none block size-full overflow-visible font-mono text-[10px]"
        >
          {Array.from({ length: 17 }, (_, i) => {
            const x = `${(100 * i) / 16}%`;
            return (
              <g key={x}>
                <line
                  className="stroke-border"
                  x1={x}
                  x2={x}
                  y1={i % 4 === 0 ? 25 : 32}
                  y2={47}
                />
                {i % 4 === 0 && (
                  <text
                    className="fill-muted-foreground"
                    dx={i === 0 ? 4 : i === 16 ? -3 : 0}
                    textAnchor={i === 0 ? "start" : i === 16 ? "end" : "middle"}
                    x={x}
                    y={15}
                  >
                    {Number(((duration * i) / 16).toFixed(2))}s
                  </text>
                )}
              </g>
            );
          })}
          <svg
            aria-hidden="true"
            overflow="visible"
            x={`${(100 * time) / duration}%`}
          >
            <path
              className="fill-primary"
              d="M-9 24 Q-9 22 -7 22 H7 Q9 22 9 24 V38 L0 47 L-9 38 Z"
            />
          </svg>
        </svg>
      </div>
    </div>
  );
}
