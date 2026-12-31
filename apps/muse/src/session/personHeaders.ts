import { PERSON_HEADER } from "@splayflo/wire";

/**
 * The header the server's gate compares with the session: the id of the
 * person this tab loaded with. None while the tab has no person. Never sent
 * on `GET /api/me`, which must name whoever is signed in now.
 */
export function personHeaders(personId: string | null): Record<string, string> {
  return personId === null ? {} : { [PERSON_HEADER]: personId };
}
