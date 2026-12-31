/** A data URL with nothing in it: a request that answers at once and holds no file. */
const EMPTY_DATA_URL = "data:,";

/**
 * Every file name or path a model file names (an FBX's textures often name a
 * path on the maker's disk) becomes an empty data URL, so loading one never
 * makes a request. A data or blob URL the loader built from the file's own
 * bytes is left alone.
 */
export function modelUrlModifier(url: string): string {
  return url.startsWith("data:") || url.startsWith("blob:")
    ? url
    : EMPTY_DATA_URL;
}
