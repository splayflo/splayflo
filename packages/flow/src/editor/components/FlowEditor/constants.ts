import { MOTION_MS } from "@splayflo/uikit";

/** The canvas's fit padding: the initial fit and Show both use it. */
export const FIT_VIEW_OPTIONS = { padding: 0.24 };

/**
 * How long Show's camera move takes, the chat's pan to a prompt put on the
 * canvas off screen, and the pan that clears a card the curtain would cover:
 * the `camera` pattern. React Flow publishes no
 * default; the 300 ms was set by eye in the browser check.
 */
export const SHOW_CASCADE_BLOCK_MS = MOTION_MS.camera;

/**
 * How far inside the narrowed canvas a card that just became active ends up
 * when the curtain would cover it (chat panel curtain spec, "Pan when it
 * opens").
 */
export const CURTAIN_PAN_MARGIN_PX = 24;

/** The action on the question a delete that takes something down asks. */
export const TAKEDOWN_DELETE_LABEL = "Delete";

/** The id of a node delete's takedown progress notice, before its node ids. */
export const TAKEDOWN_PROGRESS_ID_PREFIX = "flow-takedown:";
