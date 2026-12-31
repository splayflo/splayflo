import type { Person } from "./types";

/** The code a refused sign-up carries; Muse shows its own text for it. */
export const NOT_INVITED_CODE = "NOT_INVITED";

/** Script accounts are `<name>@scripts.splayflo.invalid`: nobody can own an address under `.invalid`. */
export const SCRIPT_EMAIL_DOMAIN = "scripts.splayflo.invalid";

/** A minted script session ends 30 days after minting, however much it is used. */
export const SCRIPT_SESSION_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Every request's person while `SPLAYFLO_DEV_IDENTITY=1` (local
 * `bun run dev`). Its `users` row is written at boot by `ensureDevUser`, so
 * usage records have a person to point at.
 */
export const DEV_PERSON = {
  id: "dev",
  email: "dev@splayflo.invalid",
  name: "Development",
  role: "admin",
  kind: "person",
  mockOnly: false,
  development: true,
} satisfies Person;

/** The 401 body when nobody is signed in: `{ error: SIGN_IN_REQUIRED_ERROR }`. The gate and `requirePerson` both send it. */
export const SIGN_IN_REQUIRED_ERROR = "Sign in required";

/** `GET` here names whoever is signed in now; the gate's person check skips it. */
export const ME_PATH = "/api/me";

export const OFFLINE_SIGN_OUT_HEADER = "X-Muse-Offline-Sign-Out";
export const OFFLINE_SIGN_OUT_VERSION = "1";
