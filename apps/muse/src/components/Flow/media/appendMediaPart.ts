/**
 * WebKit can send an empty multipart body for a File restored from IndexedDB.
 * A full Blob slice streams the same bytes and MIME without a local filename.
 */
export function appendMediaPart(
  form: FormData,
  field: "files" | "image" | "images",
  file: Blob
): void {
  form.append(field, file.slice(0, file.size, file.type));
}
