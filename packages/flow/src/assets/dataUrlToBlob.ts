export function dataUrlToBlob(dataUrl: string): Blob {
  const match = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(dataUrl);
  if (!match) {
    throw new Error("Invalid data URL");
  }
  const mime = match[1] ?? "application/octet-stream";
  const payload = match[3] ?? "";
  if (match[2]) {
    return new Blob(
      [Uint8Array.from(atob(payload), (char) => char.charCodeAt(0))],
      {
        type: mime,
      }
    );
  }
  return new Blob([decodeURIComponent(payload)], { type: mime });
}
