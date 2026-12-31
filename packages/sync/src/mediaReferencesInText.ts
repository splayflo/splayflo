import { collectMediaReferences } from "./collectMediaReferences";
import { findAssetIdShapes } from "./findAssetIdShapes";

/**
 * The asset ids stored text refers to. Text that parses is walked by
 * `collectMediaReferences`; text that does not is scanned for asset-id
 * shapes instead, and `parsed` says which happened.
 */
export function mediaReferencesInText(text: string): {
  parsed: boolean;
  references: Set<string>;
} {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { parsed: false, references: findAssetIdShapes(text) };
  }
  return { parsed: true, references: collectMediaReferences(value) };
}
