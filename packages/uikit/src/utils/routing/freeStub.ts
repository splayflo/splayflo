import type { Point } from "@/utils/bezier";
import { blockedH } from "./blockedH";
import { PAD, STUB, STUB_STEPS } from "./constants";
import { deflate } from "./deflate";
import { insideAny } from "./insideAny";
import type { Rect } from "./types";

const MIN_STUB = 5;

export type StubFit = { p: Point; soft: boolean };

function fits(
  socket: Point,
  dir: number,
  k: number,
  obs: Rect[]
): Point | null {
  const p = { x: socket.x + dir * k, y: socket.y };

  if (blockedH(socket.y, socket.x, p.x, obs)) {
    return null;
  }

  return insideAny(p.x, p.y, obs) ? null : p;
}

/**
 * The stub is the straight perpendicular run out of a socket, and it is drawn
 * unconditionally — so it must be collision-free by construction. Two tiers:
 *
 *  1. Preferred — clear of every clearance box, needing no concession.
 *  2. Accepted — clear of the real cards but inside a neighbour's margin. Legal,
 *     because clearance is a soft constraint that keeps the routed middle off
 *     the cards; the caller shrinks that one box to its bare rectangle so the
 *     route may cross the margin but never the card.
 *
 * The ladder is walked longest-first within each tier. Shortening beats
 * borrowing: a stub is measured back toward its own node, so lengthening it
 * would push further into whatever is doing the crowding.
 */
export function freeStub(
  socket: Point,
  dir: number,
  others: Rect[]
): StubFit | null {
  for (const step of STUB_STEPS) {
    const k = STUB + step;

    if (k < MIN_STUB) {
      continue;
    }

    const p = fits(socket, dir, k, others);

    if (p) {
      return { p, soft: false };
    }
  }

  const hard = others.map((b) => deflate(b, PAD));

  for (const step of STUB_STEPS) {
    const k = STUB + step;

    if (k < MIN_STUB) {
      continue;
    }

    const p = fits(socket, dir, k, hard);

    if (p) {
      return { p, soft: true };
    }
  }

  return null;
}
