/**
 * `<assetId>.<ext>`, the extension read off the MIME type's subtype
 * (`image/png` → `png`, a parameter dropped); `bin` when the type names
 * none.
 */
export function canvasExportFileName(assetId: string, type: string): string {
  const [, subtype = ""] = type.split("/");
  const [extension = ""] = subtype.split(";");
  return `${assetId}.${extension === "" ? "bin" : extension}`;
}
