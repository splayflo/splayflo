/**
 * Show the signed-in account below this question. The first button moves
 * the existing local canvases into that account.
 */
export const LEGACY_QUESTION_TEXT =
  "This browser has canvases from before you signed in. Move them into your account to see them on your other devices.";

export const MOVE_INTO_ACCOUNT_LABEL = "Move them into this account";

/**
 * The account row's text sizes, largest first: the row takes the first at
 * which the whole address fits on its one line, and past the last the line
 * scrolls.
 */
export const ACCOUNT_TEXT_STEPS = [
  "text-sm",
  "text-[13px]",
  "text-xs",
  "text-[11px]",
] satisfies string[];

export const NOT_NOW_LABEL = "Not now";

export const NOT_MINE_LABEL = "Not mine";

/** The orb menu's offer while this browser holds canvases from before sync (sync spec §12). */
export const MOVE_LEGACY_ACTION_LABEL = "Move this browser's canvases";

/** Before the move names its first canvas: a second tab's move waits here for the first. */
export const MOVING_TEXT = "Moving this browser's canvases…";

/** Asked under the canvas's name and how many of its histories cannot be read (sync spec §7). */
export const MOVE_WITHOUT_UNREADABLE_QUESTION = "Move it without them?";

export const MOVE_WITHOUT_THEM_LABEL = "Move without them";

export const KEEP_IT_HERE_LABEL = "Keep it on this browser";

export const CONTINUE_LABEL = "Continue";

/**
 * The move stopped at a canvas this tab refused to adopt because a sign-out
 * is under way (sync spec §12): that canvas and the ones after it stay on
 * this browser, unrecorded, and the question asks about them again.
 */
export const MOVE_STOPPED_SIGNING_OUT_TEXT =
  "Moving stopped because this browser is signing out.";

/** The move itself stopped (its Web Lock was refused): nothing more was moved. */
export const MOVE_FAILED_TEXT =
  "Moving this browser's canvases didn't work. Try again from the menu.";
