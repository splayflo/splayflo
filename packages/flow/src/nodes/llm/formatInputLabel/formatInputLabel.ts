/**
 * The one place the `Input N — label` string is built. The Inputs roster, the
 * text stamp, the media stamp and the bound notice must all read the same
 * numbering, so they all read the same formatter.
 */
export function formatInputLabel(index: number, sourceLabel: string): string {
  return sourceLabel === ""
    ? `Input ${index}`
    : `Input ${index} — ${sourceLabel}`;
}
