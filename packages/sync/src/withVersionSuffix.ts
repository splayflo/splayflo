/** `_v<N>` right before the extension, or before `_mock` and the extension (flow's `generatedMediaName`). */
const VERSION_SUFFIX = /_v\d+((?:_mock)?\.[A-Za-z0-9]+)$/;

/**
 * A generated media file's name with its version number replaced: a string
 * rewrite with no clock, so the server and every device rename a renumbered
 * version's file alike. A name without the suffix is returned as it is.
 */
export function withVersionSuffix(name: string, number: number): string {
  return name.replace(VERSION_SUFFIX, `_v${number}$1`);
}
