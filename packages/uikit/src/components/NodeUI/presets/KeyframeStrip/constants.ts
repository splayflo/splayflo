/**
 * The timeline's pop, in viewport pixels: wide enough for ten 56 px
 * thumbnails along a track, tall enough for a thumbnail, its seconds and the
 * ruler. Ours; a prompt's pop is 360×230.
 */
export const KEYFRAME_POP_WIDTH_PX = 560;
export const KEYFRAME_POP_HEIGHT_PX = 168;

/**
 * The popped timeline's padding inside the pop's 1 px border. Top and bottom
 * center the track's 112 px rows in the pop; the sides give an end
 * thumbnail, which overhangs the track by half its width, the same room
 * from the pop's edge as the thumbnails have from its top. Literal, because
 * Tailwind reads the classes `px-[55px] py-[27px]` from source;
 * `constants.test.ts` checks them against the sizes.
 */
export const KEYFRAME_POP_PAD_Y_PX = 27;
export const KEYFRAME_POP_PAD_X_PX = 55;

/** A thumbnail on the card's strip. */
export const KEYFRAME_STRIP_THUMB_PX = 24;

/** A thumbnail on the popped track. */
export const KEYFRAME_TRACK_THUMB_PX = 56;

/**
 * The popped track's rows, in pixels from its top: the thumbnails' centers,
 * their seconds, the ruler line, and the ruler's labels.
 */
export const KEYFRAME_TRACK_LAYOUT = {
  height: 112,
  thumbCenterY: 28,
  secondsY: 70,
  rulerY: 86,
  tickPx: 4,
  labeledTickPx: 7,
  labelY: 104,
};

/** A seconds label on the ruler every this many seconds, besides 0 and the end. */
export const KEYFRAME_LABEL_EVERY_SECONDS = 5;

/** An arrow key moves a focused thumbnail this far, and this far with Shift. */
export const KEYFRAME_KEY_STEP_SECONDS = 0.1;
export const KEYFRAME_KEY_SHIFT_STEP_SECONDS = 1;

/**
 * Keys React Flow's node wrapper acts on (it moves a selected card on the
 * arrows, selects it on Enter and Space). The popped timeline keeps them from
 * the card; Escape still reaches the window and folds the pop.
 */
export const KEYFRAME_POPPED_OWN_KEYS: readonly string[] = [
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Enter",
  " ",
];
