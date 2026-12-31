export const LABELED_LABEL = "Labeled";
export const LABELED_ROLE_SUFFIX = " · Labeled";
export const LABELED_HELP_LINES = [
  "Sent with its name drawn above it, so the model can tell references apart.",
  "Call each one by its label in your prompt.",
] satisfies readonly string[];
export const LABEL_NEEDS_NAME = "Name this node to label it";
export const LABEL_TOO_LONG = "Shorten the name to fit the label";
/** Prefix of the duplicate-label issue; the label follows. */
export const LABEL_DUPLICATE_PREFIX = "Two references are labeled ";
export const LABEL_PICTURE_MISSING = "A reference picture is no longer stored";
export const LABEL_PICTURE_UNREADABLE = "A labeled picture could not be read";
