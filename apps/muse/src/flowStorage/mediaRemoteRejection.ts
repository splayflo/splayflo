import { MediaRemoteError } from "@splayflo/flow";

/**
 * The error a media request rejects with for an answer that is none of its
 * named outcomes: a 401 says nobody is signed in (`person_changed`
 * included), a 507 that the server's store is full, and anything else is a
 * failure a later attempt may not meet.
 */
export function mediaRemoteRejection(
  status: number,
  request: string
): MediaRemoteError {
  if (status === 401) {
    return new MediaRemoteError("signed-out", `${request}: HTTP 401`);
  }
  if (status === 507) {
    return new MediaRemoteError("server-full", `${request}: HTTP 507`);
  }
  return new MediaRemoteError("failed", `${request}: HTTP ${status}`);
}
