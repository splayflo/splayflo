import {
  type MediaRemote,
  MediaRemoteError,
  SyncRemoteError,
  sha256Blob,
} from "@splayflo/flow";
import { WORLD_HEADER } from "@splayflo/sync";
import type { MediaMissingRequest } from "@splayflo/wire";
import { API_BASE } from "@/components/Flow/apiBase";
import { fetchBytesWithIdleDeadline } from "@/components/Flow/media/fetchBytesWithIdleDeadline";
import { fetchJsonWithDeadline } from "@/components/Flow/media/fetchJsonWithDeadline";
import {
  bindAuthRequest,
  type RequestAuthentication,
} from "@/session/bindAuthRequest";
import { personHeaders } from "@/session/personHeaders";
import type { FetchFn } from "@/session/types";
import {
  MEDIA_DEADLINES,
  MEDIA_FILE_PATH,
  MEDIA_MISSING_PATH,
} from "./constants";
import { isMediaMissingResponse } from "./isMediaMissingResponse";
import { isUploadRefusal } from "./isUploadRefusal";
import { mediaRemoteRejection } from "./mediaRemoteRejection";
import { sendMediaUpload } from "./sendMediaUpload";

/**
 * Muse's media remote: the three media routes on this page's own server
 * (`API_BASE`, the same as every other request), each with the person
 * header and its own deadline (`MEDIA_DEADLINES`). A 401 revokes the originating
 * attempt. The background pass ends and a later one tries again.
 */
export function createMuseMediaRemote(deps: {
  /** Who is signed in now: `museSession.tabPersonId()`, read at each call. */
  personId: () => string | null;
  authentication?: () => RequestAuthentication;
  world?: string;
  fetchFn?: FetchFn;
  createXhr?: () => XMLHttpRequest;
}): MediaRemote {
  // Looked up per call, so a test's spy on the global fetch is seen.
  const fetchFn: FetchFn = deps.fetchFn ?? ((url, init) => fetch(url, init));
  const createXhr = deps.createXhr ?? (() => new XMLHttpRequest());
  const request = (signal: AbortSignal) => {
    const personId = deps.personId();
    const auth = bindAuthRequest(deps.authentication?.(), signal, personId);
    if (auth === null) {
      throw new MediaRemoteError(
        "signed-out",
        "Media authentication is unavailable"
      );
    }
    return {
      ...auth,
      headers: {
        ...personHeaders(personId),
        ...(deps.world === undefined ? {} : { [WORLD_HEADER]: deps.world }),
      },
    };
  };
  const checkWorld = (status: number) => {
    if (deps.world !== undefined && status === 409) {
      throw new SyncRemoteError("world-mismatch");
    }
  };

  return {
    personId: deps.personId,

    missing: async (hashes, signal) => {
      const auth = request(signal);
      const body: MediaMissingRequest = { hashes: [...hashes] };
      const reply = await fetchJsonWithDeadline({
        fetchFn,
        url: `${API_BASE}${MEDIA_MISSING_PATH}`,
        init: {
          method: "POST",
          headers: { "Content-Type": "application/json", ...auth.headers },
          body: JSON.stringify(body),
        },
        deadlineMs: MEDIA_DEADLINES.missingMs,
        signal: auth.signal,
        unauthorizedAtHeaders: deps.authentication !== undefined,
      });
      if (!reply.ok) {
        throw new MediaRemoteError("failed", reply.error);
      }
      auth.observe(reply.status);
      checkWorld(reply.status);
      if (reply.status === 200 && isMediaMissingResponse(reply.payload)) {
        return reply.payload.missing;
      }
      throw mediaRemoteRejection(reply.status, "Media missing");
    },

    upload: async (hash, blob, signal) => {
      const auth = request(signal);
      const reply = await sendMediaUpload({
        createXhr,
        url: `${API_BASE}${MEDIA_FILE_PATH}${hash}`,
        blob,
        headers: auth.headers,
        signal: auth.signal,
        unauthorizedAtHeaders: deps.authentication !== undefined,
      });
      if (!reply.ok) {
        throw new MediaRemoteError("failed", reply.error);
      }
      auth.observe(reply.status);
      checkWorld(reply.status);
      if (reply.status === 200) {
        return "stored";
      }
      if (isUploadRefusal(reply.status, reply.text)) {
        return "refused";
      }
      throw mediaRemoteRejection(reply.status, "Media upload");
    },

    download: async (hash, signal) => {
      const auth = request(signal);
      const reply = await fetchBytesWithIdleDeadline({
        fetchFn,
        url: `${API_BASE}${MEDIA_FILE_PATH}${hash}`,
        requestHeaders: auth.headers,
        idleMs: MEDIA_DEADLINES.downloadIdleMs,
        signal: auth.signal,
        unauthorizedAtHeaders: deps.authentication !== undefined,
      });
      if (!reply.ok) {
        throw new MediaRemoteError("failed", reply.error);
      }
      const { status } = reply.response;
      auth.observe(status);
      if (status === 404) {
        return;
      }
      if (status !== 200) {
        throw mediaRemoteRejection(status, "Media download");
      }
      const blob = new Blob([reply.bytes], {
        type: reply.response.headers.get("Content-Type") ?? "",
      });
      if ((await sha256Blob(blob)) !== hash) {
        console.warn(`muse: the server sent other bytes for ${hash}`);
        throw new MediaRemoteError(
          "failed",
          "The downloaded bytes do not match their hash"
        );
      }
      return blob;
    },
  };
}
