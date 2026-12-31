/**
 * A MIME type reduced to `type/subtype`: parameters dropped, trimmed, lowercased.
 *
 * Shared so that classification (`kindFromMime`) and membership
 * (`SUPPORTED_MEDIA_MIMES`) can never disagree about what a string names.
 */
export function normalizeMimeType(raw: string): string {
  return raw.split(";", 1)[0].trim().toLowerCase();
}
