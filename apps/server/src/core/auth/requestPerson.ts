import { status } from "elysia";
import { HTTP_STATUS } from "@/constants/status";
import { SIGN_IN_REQUIRED_ERROR } from "./constants";
import type { Person } from "./types";

/**
 * The person the gate identified, per request. Elysia hands the gate's
 * `onRequest` and the route handler the same Request object, so a WeakMap
 * keyed by it carries the person to every handler, and drops the entry with
 * the request.
 */
const people = new WeakMap<Request, Person>();

export function setRequestPerson(request: Request, person: Person): void {
  people.set(request, person);
}

export function getRequestPerson(request: Request): Person | null {
  return people.get(request) ?? null;
}

/** For handlers behind the gate: the person, or a thrown 401. */
export function requirePerson(request: Request): Person {
  const person = people.get(request);
  if (person === undefined) {
    throw status(HTTP_STATUS.UNAUTHORIZED, { error: SIGN_IN_REQUIRED_ERROR });
  }
  return person;
}
