async function toPngBlob(blob: Blob): Promise<Blob | null> {
  if (blob.type === "image/png") {
    return blob;
  }

  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;

  const context = canvas.getContext("2d");

  if (context === null) {
    bitmap.close();
    return null;
  }

  try {
    context.drawImage(bitmap, 0, 0);
  } finally {
    bitmap.close();
  }

  return await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, "image/png");
  });
}

async function fetchPng(src: string): Promise<Blob> {
  const response = await fetch(src);
  if (!response.ok) {
    throw new Error("Image source is unavailable");
  }
  const png = await toPngBlob(await response.blob());
  if (png === null) {
    throw new Error("Image could not be encoded");
  }
  return png;
}

/**
 * Writes an image to the clipboard as PNG bytes. Non-PNG sources are re-encoded
 * through a canvas first: `ClipboardItem` support for other image types is not
 * dependable across browsers. Resolves false on any failure so clipboard
 * limitations never throw into a render tree.
 */
export async function copyImageToClipboard(src: string): Promise<boolean> {
  try {
    if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
      return false;
    }

    // Begin the write in the click handler so it keeps user activation while
    // the full-size source is fetched and converted.
    const png = fetchPng(src);
    const write = (async () => {
      const item = new ClipboardItem({ "image/png": png });
      await navigator.clipboard.write([item]);
    })();
    await Promise.all([png, write]);

    return true;
  } catch {
    return false;
  }
}
