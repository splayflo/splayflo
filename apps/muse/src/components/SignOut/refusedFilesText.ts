/**
 * Step 3's line for the refused files sign-out would delete (sync spec §12:
 * "N files the server refused are only on this device and would be
 * deleted"), in the singular for one.
 */
export function refusedFilesText(count: number): string {
  return count === 1
    ? "1 file the server refused is only on this device and would be deleted"
    : `${count} files the server refused are only on this device and would be deleted`;
}
