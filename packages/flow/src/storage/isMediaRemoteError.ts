import { MediaRemoteError } from "./errors";

/** True for an error a media remote rejected with; the uploader reads its `kind`. */
export function isMediaRemoteError(error: unknown): error is MediaRemoteError {
  return error instanceof MediaRemoteError;
}
