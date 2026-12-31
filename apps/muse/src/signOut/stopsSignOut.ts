import type { SignOutFound } from "./types";

/**
 * Whether step 3's check stops the sign-out (sync spec §12): any change,
 * upload, run or generation command not on the server, a file offer due,
 * a refused file, or a check that could not ask the server.
 */
export function stopsSignOut(found: SignOutFound): boolean {
  return (
    !found.checked ||
    found.changes > 0 ||
    found.uploads > 0 ||
    found.runs > 0 ||
    (found.generationCommands ?? 0) > 0 ||
    found.offerDue ||
    found.refused > 0
  );
}
