export const MIME_EXTENSIONS: Readonly<Record<string, string>> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "audio/mp4": "m4a",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "video/mp4": "mp4",
  "video/webm": "webm",
};

/**
 * Model files a 3D job returns. Stored and named, never imported: they are not
 * in `MIME_EXTENSIONS`, so `SUPPORTED_MEDIA_MIMES`, `MEDIA_FILE_ACCEPT` and
 * `screenMediaFiles` do not know them.
 */
export const MODEL_MIME_EXTENSIONS: Readonly<Record<string, string>> = {
  "model/gltf-binary": "glb",
  "application/vnd.autodesk.fbx": "fbx",
};
