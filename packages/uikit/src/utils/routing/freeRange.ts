import type { Point } from "@/utils/bezier";
import { LATTICE_EPS, MIN_JOG, STUB } from "./constants";
import { pinRange } from "./pinRange";
import type { FreeRange, Member, Rect } from "./types";

/**
 * How far a member may slide across its axis.
 *
 * Cards: every clearance box whose interior overlaps the member's span bounds
 * it on the side the box lies. The span's ends are where the neighbouring runs
 * attach, so this also keeps those runs out of the box as they stretch. A
 * member already inside a box overlapping its span sits where the search
 * conceded that clearance, and is pinned.
 *
 * Neighbour runs: the runs joining each end must stay at least `MIN_JOG` long,
 * so corners stay roundable and the wire cannot fold. A socket stub keeps
 * `min(its length, STUB)` instead, so spreading never shortens a stub the
 * ladder already shortened. A run already shorter than its margin bounds the
 * member at its current coordinate: it may move away from that end, not toward.
 *
 * Other wires' runs: moving the member stretches the neighbour on the side it
 * moves away from, along that neighbour's own line. `others` holds every run
 * on the other axis, stubs included; a run of another wire on the same line,
 * ahead of the stretch, stops it `MIN_JOG` short, or at once if it is nearer
 * than that already, unless it runs through the neighbour's far end: wires
 * sharing a socket share that line by design. Without this a horizontal
 * spread pushed one wire's vertical end to end onto another's, and the two
 * read as one wire.
 */
export function freeRange(
  m: Member,
  points: Point[],
  boxes: Rect[],
  others: Member[] = []
): FreeRange {
  const c = m.coord;
  let cardLo = Number.NEGATIVE_INFINITY;
  let cardHi = Number.POSITIVE_INFINITY;

  for (const b of boxes) {
    const acrossLo = m.vertical ? b.x : b.y;
    const acrossHi = m.vertical ? b.x + b.w : b.y + b.h;
    const alongLo = m.vertical ? b.y : b.x;
    const alongHi = m.vertical ? b.y + b.h : b.x + b.w;

    if (!(alongLo < m.hi && alongHi > m.lo)) {
      continue;
    }

    if (c > acrossLo && c < acrossHi) {
      return pinRange(c);
    }

    if (acrossHi <= c) {
      cardLo = Math.max(cardLo, acrossHi);
    }

    if (acrossLo >= c) {
      cardHi = Math.min(cardHi, acrossLo);
    }
  }

  let runLo = Number.NEGATIVE_INFINITY;
  let runHi = Number.POSITIVE_INFINITY;
  const last = points.length - 1;
  const ends = [
    {
      far: points[m.index - 1],
      near: points[m.index],
      socket: m.index - 1 === 0,
    },
    {
      far: points[m.index + 2],
      near: points[m.index + 1],
      socket: m.index + 2 === last,
    },
  ];

  for (const { far, near, socket } of ends) {
    const f = m.vertical ? far.x : far.y;
    const length = Math.abs(f - c);
    const margin = socket ? Math.min(length, STUB) : MIN_JOG;
    const bound = length < margin ? c : null;

    if (f < c) {
      runLo = Math.max(runLo, bound ?? f + margin);
    } else if (f > c) {
      runHi = Math.min(runHi, bound ?? f - margin);
    }

    // The neighbour lies on the line through `near`, across the member's axis.
    const line = m.vertical ? near.y : near.x;

    for (const o of others) {
      // A run through the neighbour's far end already shares its line there —
      // two wires into one socket share its stub — so stretching adds nothing.
      const sharesEnd = o.lo <= f + LATTICE_EPS && o.hi >= f - LATTICE_EPS;

      if (
        o.route === m.route ||
        Math.abs(o.coord - line) >= LATTICE_EPS ||
        sharesEnd
      ) {
        continue;
      }

      if (f < c && o.hi > c) {
        runHi = Math.min(runHi, o.lo - MIN_JOG >= c ? o.lo - MIN_JOG : c);
      } else if (f > c && o.lo < c) {
        runLo = Math.max(runLo, o.hi + MIN_JOG <= c ? o.hi + MIN_JOG : c);
      }
    }
  }

  return { cardLo, cardHi, runLo, runHi };
}
