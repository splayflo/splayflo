const WEBP_PREFIX = "data:image/webp;base64,";

/**
 * Re-encodes a WebP data URL as PNG, and returns any other data URL as it is.
 *
 * Some OpenRouter image models take only JPEG and PNG references:
 * microsoft/mai-image-2.6-flash refused a WebP with 'Unsupported image file
 * type'. No catalog field says which models those are, so every WebP goes
 * as PNG; PNG is lossless, so the model sees the same pixels. The route has
 * already typed the image from its bytes, so the label here is the format.
 */
export async function webpDataUrlToPng(dataUrl: string): Promise<string> {
  if (!dataUrl.startsWith(WEBP_PREFIX)) {
    return dataUrl;
  }
  const webp = Buffer.from(dataUrl.slice(WEBP_PREFIX.length), "base64");
  const png = await new Bun.Image(webp, { autoOrient: false }).png().bytes();
  return `data:image/png;base64,${Buffer.from(png).toString("base64")}`;
}
