/**
 * "This browser was last used by …": what continuing as the person signed in
 * now means for the one who was here. Each person's canvases live in their
 * own database (sync spec §12), so the new person's page opens none of them,
 * and the earlier person's runs resume from their ledgers on their next page.
 */
export const PERSON_CHANGED_STAYS_TEXT =
  "Their canvases stay on this browser for them, and runs they started here pick up again when they next sign in here.";
