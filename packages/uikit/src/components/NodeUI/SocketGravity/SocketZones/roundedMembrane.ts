import type { Vec2 } from "@/components/NodeUI/SocketGravity/SocketGravity.types";

/** Compact C2 blend with a bounded gap and continuous split. */
export function roundedMembrane(
  home: Vec2,
  tip: Vec2,
  radius: number,
  tipRadius: number,
  neckLength: number
) {
  const distance = Math.hypot(tip.x - home.x, tip.y - home.y);
  const r1 = Math.max(0, radius);
  const r2 = Math.max(0, tipRadius);
  const direction = distance
    ? { x: (tip.x - home.x) / distance, y: (tip.y - home.y) / distance }
    : { x: 1, y: 0 };
  const world = (x: number, y: number): Vec2 => ({
    x: home.x + direction.x * x - direction.y * y,
    y: home.y + direction.y * x + direction.x * y,
  });
  const circle = (center: Vec2, r: number) =>
    `M ${center.x + r} ${center.y} A ${r} ${r} 0 1 0 ${center.x - r} ${center.y} A ${r} ${r} 0 1 0 ${center.x + r} ${center.y} Z`;
  const empty = { neck: 0, joins: [], outlines: [] };
  if (distance <= Math.abs(r1 - r2) || !r1 || !r2) {
    return {
      ...empty,
      state: "enveloped",
      path: circle(r1 >= r2 ? home : tip, Math.max(r1, r2)),
    };
  }
  const smooth = (value: number) => {
    const t = Math.max(0, Math.min(1, value));
    return t * t * t * (t * (t * 6 - 15) + 10);
  };
  // A cubic smooth minimum has continuous curvature at its support boundary.
  // Its maximum extension across empty space is k / 3, bounded by neckLength.
  const small = Math.min(r1, r2);
  const gap = distance - r1 - r2;
  const reach = smooth((gap + small) / (neckLength + small));
  const k = Math.max(
    0.001,
    (small * 1.5 + (neckLength * 3 - small * 1.5) * reach) *
      smooth((distance - Math.abs(r1 - r2)) / (small * 1.5))
  );
  const field = (x: number, y: number) => {
    const a = Math.hypot(x, y) - r1;
    const b = Math.hypot(x - distance, y) - r2;
    const h = Math.max(0, 1 - Math.abs(a - b) / k);
    return Math.min(a, b) - (k * h * h * h) / 6;
  };
  const root = (from: number, to: number) => {
    let left = from;
    let right = to;
    const inside = field(left, 0) <= 0;
    for (let i = 0; i < 32; i++) {
      const middle = (left + right) / 2;
      if (field(middle, 0) <= 0 === inside) {
        left = middle;
      } else {
        right = middle;
      }
    }
    return (left + right) / 2;
  };
  const start = root(-r1 - k, 0);
  const end = root(distance, distance + r2 + k);
  const intervals: { start: number; end: number }[] = [];
  // The only possible axis gap lies between the two facing circle tips. Its
  // center is the smooth-min saddle; bracket it explicitly, even subpixel.
  const saddle = (distance + r1 - r2) / 2;
  const saddleField = field(saddle, 0);
  if (distance > r1 + r2 && saddleField >= 0) {
    intervals.push(
      { start, end: root(r1, saddle) },
      { start: root(saddle, distance - r2), end }
    );
  } else {
    intervals.push({ start, end });
  }
  const outlines: Vec2[][] = [];
  const paths: string[] = [];
  let neck = Number.POSITIVE_INFINITY;
  for (const interval of intervals) {
    const top: Vec2[] = [];
    // Resolve both the round caps and the saddle explicitly. Sampling across
    // the waist without the saddle would skip a subpixel pinch and pop apart.
    const anchors =
      intervals.length === 1 && distance > r1 + r2
        ? [interval.start, saddle, interval.end]
        : [interval.start, interval.end];
    const samples: number[] = [];
    const steps = anchors.length === 3 ? 72 : 144;
    for (let segment = 1; segment < anchors.length; segment++) {
      const a = anchors[segment - 1];
      const b = anchors[segment];
      if (a === undefined || b === undefined) {
        continue;
      }
      for (let i = segment === 1 ? 0 : 1; i <= steps; i++) {
        samples.push(a + ((b - a) * (1 - Math.cos((Math.PI * i) / steps))) / 2);
      }
    }
    for (const [i, x] of samples.entries()) {
      let low = 0;
      let high = Math.max(r1, r2) + k;
      for (let j = 0; j < 24; j++) {
        const y = (low + high) / 2;
        if (field(x, y) < 0) {
          low = y;
        } else {
          high = y;
        }
      }
      const y = i === 0 || i === samples.length - 1 ? 0 : (low + high) / 2;
      top.push({ x, y });
      if (x >= r1 && x <= distance - r2) {
        neck = Math.min(neck, y * 2);
      }
    }
    const local = [
      ...top,
      ...top
        .slice(1, -1)
        .reverse()
        .map(({ x, y }) => ({ x, y: -y })),
    ];
    // Round the tiny tip created at the topology change. Arc-length filtering
    // spreads the turn over a few pixels, not over the entire circle or neck.
    // It also prevents an exact saddle frame from exposing a pointed cusp.
    const lengths = [0];
    let perimeter = 0;
    for (let i = 0; i < local.length; i++) {
      const a = local[i];
      const b = local[(i + 1) % local.length];
      if (!(a && b)) {
        continue;
      }
      perimeter += Math.hypot(b.x - a.x, b.y - a.y);
      lengths.push(perimeter);
    }
    const sample = (length: number): Vec2 => {
      const wrapped = ((length % perimeter) + perimeter) % perimeter;
      let low = 0;
      let high = local.length;
      while (high - low > 1) {
        const middle = Math.floor((low + high) / 2);
        if ((lengths[middle] ?? 0) <= wrapped) {
          low = middle;
        } else {
          high = middle;
        }
      }
      const a = local[low];
      const b = local[(low + 1) % local.length];
      if (!(a && b)) {
        return { x: 0, y: 0 };
      }
      const start = lengths[low] ?? 0;
      const span = (lengths[low + 1] ?? perimeter) - start;
      const t = span ? (wrapped - start) / span : 0;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    };
    const points = local.map((point, index) => {
      const length = lengths[index] ?? 0;
      // Both topologies converge on the same unsmoothed saddle. A fixed
      // filter width would retract two new caps abruptly at this boundary.
      const width =
        small *
        0.2 *
        Math.min(1, Math.sqrt(Math.abs(saddleField) / (small * 0.003))) *
        smooth(1 - Math.abs(point.x - saddle) / small);
      let x = 0;
      let y = 0;
      for (const [i, weight] of [1, 4, 6, 4, 1].entries()) {
        const p = sample(length + (i - 2) * width);
        x += (p.x * weight) / 16;
        y += (p.y * weight) / 16;
      }
      return world(x, y);
    });
    outlines.push(points);
    const xy = (p: Vec2) => `${p.x} ${p.y}`;
    const first = points[0];
    if (!first) {
      continue;
    }
    let path = `M ${xy(first)}`;
    for (let i = 0; i < points.length; i++) {
      const previous = points[(i + points.length - 1) % points.length];
      const a = points[i];
      const b = points[(i + 1) % points.length];
      const next = points[(i + 2) % points.length];
      if (!(previous && a && b && next)) {
        continue;
      }
      path += ` C ${xy({ x: a.x + (b.x - previous.x) / 6, y: a.y + (b.y - previous.y) / 6 })} ${xy({ x: b.x - (next.x - a.x) / 6, y: b.y - (next.y - a.y) / 6 })} ${xy(b)}`;
    }
    paths.push(`${path} Z`);
  }
  return {
    path: paths.join(" "),
    state: intervals.length === 1 ? "joined" : "separate",
    neck: intervals.length === 1 && Number.isFinite(neck) ? neck : 0,
    joins: [],
    outlines,
  };
}
