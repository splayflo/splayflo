import { JOB_DEADLINES } from "./constants";

/** A reply arrived, or the submit gave up without one. */
export type JobSubmitReply =
  | { ok: true; status: number; text: string; retryAfter: string | null }
  | { ok: false; error: string };

type SendJobSubmitArgs = {
  createXhr: () => XMLHttpRequest;
  url: string;
  body: FormData;
  /** Set on the request before it is sent, such as the tab's person. */
  headers?: Record<string, string>;
  signal?: AbortSignal;
  /** Return a protected request's 401 without waiting for its body. */
  unauthorizedAtHeaders?: boolean;
};

const STALLED_UPLOAD_ERROR = `The upload made no progress for ${JOB_DEADLINES.submitIdleMs / 1000} s`;
const MISSING_REPLY_ERROR = `No reply ${JOB_DEADLINES.submitReplyMs / 1000} s after the upload finished`;

/**
 * PUTs a job submit through XMLHttpRequest, the only browser API that reports
 * upload progress. It gives up when the upload makes no progress for
 * `submitIdleMs`, or when the complete reply has not arrived `submitReplyMs`
 * after the last byte left. A reply with status 0 is a closed connection.
 */
export function sendJobSubmit({
  createXhr,
  url,
  body,
  headers = {},
  signal,
  unauthorizedAtHeaders = false,
}: SendJobSubmitArgs): Promise<JobSubmitReply> {
  return new Promise<JobSubmitReply>((resolve) => {
    const xhr = createXhr();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let settled = false;

    const finish = (reply: JobSubmitReply) => {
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
      arm(JOB_DEADLINES.submitReplyMs, MISSING_REPLY_ERROR);
    const onAbort = () => giveUp("Submit stopped");

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.loaded >= event.total) {
        awaitReply();
        return;
      }
      arm(JOB_DEADLINES.submitIdleMs, STALLED_UPLOAD_ERROR);
    };
    xhr.upload.onload = awaitReply;
    xhr.onload = () => {
      if (xhr.status === 0) {
        finish({ ok: false, error: "The connection closed without a reply" });
        return;
      }
      finish({
        ok: true,
        status: xhr.status,
        text: xhr.responseText,
        retryAfter: xhr.getResponseHeader("Retry-After"),
      });
    };
    xhr.onerror = () =>
      finish({ ok: false, error: "Network error during submit" });
    if (unauthorizedAtHeaders) {
      xhr.onreadystatechange = () => {
        if (
          !settled &&
          xhr.readyState === xhr.HEADERS_RECEIVED &&
          xhr.status === 401
        ) {
          finish({
            ok: true,
            status: 401,
            text: "",
            retryAfter: xhr.getResponseHeader("Retry-After"),
          });
          xhr.abort();
        }
      };
    }

    if (signal?.aborted) {
      finish({ ok: false, error: "Submit stopped" });
      return;
    }
    signal?.addEventListener("abort", onAbort, { once: true });
    xhr.open("PUT", url);
    for (const [name, value] of Object.entries(headers)) {
      xhr.setRequestHeader(name, value);
    }
    arm(JOB_DEADLINES.submitIdleMs, STALLED_UPLOAD_ERROR);
    xhr.send(body);
  });
}
