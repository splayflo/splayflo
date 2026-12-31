import { isRecord } from "@splayflo/flow";
import {
  PAGE_NAME_MAX_CHARS,
  PAGES_PATH,
  type PublishPageRequest,
} from "@splayflo/wire";
import { API_BASE } from "@/components/Flow/apiBase";
import {
  fetchJsonWithDeadline,
  type JsonReply,
} from "@/components/Flow/media/fetchJsonWithDeadline";
import { WEB_PAGE_DEADLINES } from "@/components/Flow/webPage/constants";
import type {
  PageRequestDeps,
  PublishPageResult,
} from "@/components/Flow/webPage/types";
import { museSession } from "@/session/museSession";
import { personHeaders } from "@/session/personHeaders";
import { sendAcrossSignIn } from "@/session/sendAcrossSignIn";
import { isPublishPageResponse } from "./isPublishPageResponse";

/**
 * `PUT /api/muse/pages/:id`: creates the page, or replaces it. Waits across
 * a sign-in, with the person header and `WEB_PAGE_DEADLINES.publishMs` on
 * each send. The name is cut to what the server takes. An aborted `signal`
 * sends nothing more. Never rejects.
 */
export async function publishPage(
  pageId: string,
  request: PublishPageRequest,
  deps: PageRequestDeps = {}
): Promise<PublishPageResult> {
  // Looked up per call, so a test's stub of the global fetch is seen.
  const fetchFn = deps.fetchFn ?? ((url, init) => fetch(url, init));
  const session = deps.session ?? museSession;
  const body: PublishPageRequest = {
    ...request,
    name: request.name.slice(0, PAGE_NAME_MAX_CHARS),
  };
  const { signal } = deps;
  const reply = await sendAcrossSignIn({
    session,
    // Ends a wait for sign-in. It never reaches the request itself: a PUT
    // already sent runs to its answer, so the caller knows whether it landed.
    signal,
    send: (_requestSignal, authority) =>
      signal?.aborted
        ? Promise.resolve<JsonReply>({ ok: false, error: "Stopped" })
        : fetchJsonWithDeadline({
            fetchFn,
            url: `${API_BASE}${PAGES_PATH}${pageId}`,
            init: {
              method: "PUT",
              headers: {
                "Content-Type": "application/json",
                ...personHeaders(session.tabPersonId()),
              },
              body: JSON.stringify(body),
            },
            deadlineMs: WEB_PAGE_DEADLINES.publishMs,
            signal: authority?.signal,
            unauthorizedAtHeaders: authority !== undefined,
          }),
    refused: (answer) => answer.ok && answer.status === 401,
  });
  if (reply === null || !reply.ok) {
    return { ok: false, reason: "failed" };
  }
  if (reply.status === 200 && isPublishPageResponse(reply.payload)) {
    return { ok: true, publishedAt: reply.payload.publishedAt };
  }
  const code = isRecord(reply.payload) ? reply.payload.code : undefined;
  if (reply.status === 409 && code === "taken") {
    return { ok: false, reason: "taken" };
  }
  if (reply.status === 409 && code === "media_missing") {
    return { ok: false, reason: "media_missing" };
  }
  if (reply.status === 400) {
    return { ok: false, reason: "invalid" };
  }
  return { ok: false, reason: "failed" };
}
