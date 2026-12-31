/**
 * Line-length cap for expanded prose: 832px, roughly 104 characters at the
 * expanded 16px body type — the top of the readable band. Its own module
 * because ViewerTabs imports it and ViewerNode.tsx imports ViewerTabs.
 */
export const VIEWER_READING_MEASURE = "max-w-[52rem]";

/**
 * Tallest cursor-mode media renders in the node card. A card hugging new media
 * is sized from the number; the media renders with the class.
 */
export const VIEWER_MEDIA_MAX_HEIGHT_PX = 384;
/**
 * The same limit, or the pane height when the card is shorter, so media scales
 * down instead of running past the card's bottom edge. Keep this a complete
 * literal so Tailwind can detect and generate the class.
 */
export const VIEWER_MEDIA_MAX_HEIGHT_CLASS = "max-h-[min(24rem,100%)]";
/**
 * The same limit for the pending skeleton's sizer, which sits in a box of its
 * own: it caps against the media pane through container units instead.
 */
export const VIEWER_SKELETON_MAX_HEIGHT_CLASS = "max-h-[min(24rem,100cqh)]";
/**
 * The short side of the media a pending skeleton reports to the card fit. The
 * card sizes itself from it as from a loaded image. Media scales down, never
 * up, so any result whose short side is at least `VIEWER_MEDIA_MAX_HEIGHT_PX`
 * asks for the same card as this, and the card does not move again when it
 * lands. A smaller result fits the card down to its own size.
 */
export const VIEWER_SKELETON_SHORT_SIDE_PX = 1024;
