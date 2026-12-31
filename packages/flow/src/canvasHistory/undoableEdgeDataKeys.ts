/**
 * The edge data keys a structure step takes (Yjs editor model spec §3,
 * "Scope"): a generate node's input role, a Parallax Scene wire's settings
 * (`parallaxLayer` on the Scene socket, `parallaxObject` on Moving things;
 * `parallaxRow` stays so an undo that restores an old wire's data is still a
 * structure step), a Compose layer's settings, and a picture wire's keyframe
 * time (`llmKeyframeTime`, a share of the clip).
 */
export const UNDOABLE_EDGE_DATA_KEYS: readonly string[] = [
  "wireBands",
  "llmInputIntent",
  "llmKeyframeTime",
  "llmSelectedKeyframeTimes",
  "parallaxRow",
  "parallaxLayer",
  "parallaxObject",
  "composeLayer",
  "composeSource",
];
