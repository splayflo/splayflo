import { MEDIA_DEADLINES } from "./constants";

/** A reply arrived, or the upload gave up without one. */
export type MediaUploadReply =
  | { ok: true; status: number; text: string }
  | { ok: false; error: string };

type SendMediaUploadArgs = {
  createXhr: () => XMLHttpRequest;
  url: string;
  blob: Blob;
  /** Set on the request before it is sent: the tab's person. */
  headers?: Record<string, string>;
  signal?: AbortSignal;
  /** Return a protected request's 401 without waiting for its body. */
  unauthorizedAtHeaders?: boolean;
};

const STALLED_UPLOAD_ERROR = `The upload made no progress for ${MEDIA_DEADLINES.uploadIdleMs / 1000} s`;
const MISSING_REPLY_ERROR = `No reply ${MEDIA_DEADLINES.uploadReplyMs / 1000} s after the upload finished`;

/**
 * PUTs one file's raw bytes through XMLHttpRequest, the only browser API that
 * reports upload progress, so a large file that keeps moving is never cut
 * off. It gives up when the upload makes no progress for `uploadIdleMs`, or
 * when the complete reply has not arrived `uploadReplyMs` after the last
 * byte left. A reply with status 0 is a closed connection. Built like
 * `sendJobSubmit`, which sends a form instead.
 */
export function sendMediaUpload({
  createXhr,
  url,
  blob,
  headers = {},
  signal,
  unauthorizedAtHeaders = false,
}: SendMediaUploadArgs): Promise<MediaUploadReply> {
  return new Promise<MediaUploadReply>((resolve) => {
    const xhr = createXhr();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let settled = false;

    const finish = (reply: MediaUploadReply) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      resolve(reply);
    };
    const giveUp = (error: string) => {
      finish({ ok: false, error });
      xhr.abort();
    };
    const arm = (ms: number, error: string) => {
      if (settled) {
        return;
      }
      clearTimeout(timer);
      timer = setTimeout(() => giveUp(error), ms);
    };
    const awaitReply = () =>
      arm(MEDIA_DEADLINES.uploadReplyMs, MISSING_REPLY_ERROR);
    const onAbort = () => giveUp("Upload stopped");

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.loaded >= event.total) {
        awaitReply();
        return;
      }
      arm(MEDIA_DEADLINES.uploadIdleMs, STALLED_UPLOAD_ERROR);
    };
    xhr.upload.onload = awaitReply;
    xhr.onload = () => {
      if (xhr.status === 0) {
        finish({ ok: false, error: "The connection closed without a reply" });
        return;
      }
      finish({ ok: true, status: xhr.status, text: xhr.responseText });
    };
    xhr.onerror = () =>
      finish({ ok: false, error: "Network error during upload" });
    if (unauthorizedAtHeaders) {
      xhr.onreadystatechange = () => {
        if (
          !settled &&
          xhr.readyState === xhr.HEADERS_RECEIVED &&
          xhr.status === 401
        ) {
          finish({ ok: true, status: 401, text: "" });
          xhr.abort();
        }
      };
    }

    if (signal?.aborted) {
      finish({ ok: false, error: "Upload stopped" });
      return;
    }
    signal?.addEventListener("abort", onAbort, { once: true });
    xhr.open("PUT", url);
    for (const [name, value] of Object.entries(headers)) {
      xhr.setRequestHeader(name, value);
    }
    arm(MEDIA_DEADLINES.uploadIdleMs, STALLED_UPLOAD_ERROR);
    xhr.send(blob);
  });
}
