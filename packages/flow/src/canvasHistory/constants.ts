/**
 * A pause in a prompt's typing longer than this starts a new undo step (Yjs
 * editor model spec, Decisions, row 16): Tiptap's own `newGroupDelay`.
 */
export const PROMPT_PAUSE_MS = 500;
/** The label of a step of prompt typing. */
export const PROMPT_STEP_LABEL = "Edit prompt";
