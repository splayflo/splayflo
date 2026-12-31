import { SYNC_DEADLINES } from "./constants";

/** A reply arrived, its body as bytes whatever its status, or the exchange gave up without one. */
export type SyncExchangeReply =
  | { ok: true; status: number; bytes: Uint8Array }
  | { ok: false; error: string };

type SendSyncExchangeArgs = {
  createXhr: () => XMLHttpRequest;
  url: string;
  /** The exchange request, lib0-framed. */
  body: Uint8Array;
  /** Set on the request before it is sent: the world and the tab's person. */
  headers: Record<string, string>;
  signal?: AbortSignal;
  /** Return a protected request's 401 without waiting for its body. */
  unauthorizedAtHeaders?: boolean;
};

/** XMLHttpRequest takes no view of a SharedArrayBuffer as a body: such bytes are copied first. */
function isArrayBufferBacked(
  bytes: Uint8Array
): bytes is Uint8Array<ArrayBuffer> {
  return bytes.buffer instanceof ArrayBuffer;
}

const STALLED_UPLOAD_ERROR = `The exchange's upload made no progress for ${SYNC_DEADLINES.exchangeIdleMs / 1000} s`;
const MISSING_REPLY_ERROR = `No reply ${SYNC_DEADLINES.exchangeReplyMs / 1000} s after the last byte`;

/**
 * POSTs one sync exchange's bytes through XMLHttpRequest, built as
 * `sendMediaUpload`: XHR is the only browser API that reports upload
 * progress, so a large exchange that keeps moving is never cut off. It
 * gives up when the upload makes no progress for `exchangeIdleMs`, or when
 * the complete reply has not arrived `exchangeReplyMs` after the last byte
 * left; each part of the reply that arrives (a whole history can be one)
 * starts that wait again. The reply is read as an ArrayBuffer. A reply with
 * status 0 is a closed connection. An abort settles it at once and stops
 * the request.
 */
export function sendSyncExchange({
  createXhr,
  url,
  body,
  headers,
  signal,
  unauthorizedAtHeaders = false,
}: SendSyncExchangeArgs): Promise<SyncExchangeReply> {
  return new Promise<SyncExchangeReply>((resolve) => {
    const xhr = createXhr();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let settled = false;

    const finish = (reply: SyncExchangeReply) => {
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
      arm(SYNC_DEADLINES.exchangeReplyMs, MISSING_REPLY_ERROR);
    const onAbort = () => giveUp("Stopped");

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.loaded >= event.total) {
        awaitReply();
        return;
      }
      arm(SYNC_DEADLINES.exchangeIdleMs, STALLED_UPLOAD_ERROR);
    };
    xhr.upload.onload = awaitReply;
    xhr.onprogress = awaitReply;
    xhr.onload = () => {
      if (xhr.status === 0) {
        finish({ ok: false, error: "The connection closed without a reply" });
        return;
      }
      const response: unknown = xhr.response;
      if (!(response instanceof ArrayBuffer)) {
        finish({ ok: false, error: "The reply could not be read" });
        return;
      }
      finish({ ok: true, status: xhr.status, bytes: new Uint8Array(response) });
    };
    xhr.onerror = () =>
      finish({ ok: false, error: "Network error during the exchange" });
    if (unauthorizedAtHeaders) {
      xhr.onreadystatechange = () => {
        if (
          !settled &&
          xhr.readyState === xhr.HEADERS_RECEIVED &&
          xhr.status === 401
        ) {
          finish({ ok: true, status: 401, bytes: new Uint8Array(0) });
          xhr.abort();
        }
      };
    }

    if (signal?.aborted) {
      finish({ ok: false, error: "Stopped" });
      return;
    }
    signal?.addEventListener("abort", onAbort, { once: true });
    xhr.open("POST", url);
    xhr.responseType = "arraybuffer";
    for (const [name, value] of Object.entries(headers)) {
      xhr.setRequestHeader(name, value);
    }
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    arm(SYNC_DEADLINES.exchangeIdleMs, STALLED_UPLOAD_ERROR);
    xhr.send(isArrayBufferBacked(body) ? body : body.slice());
  });
}
