import { PAGES_PATH } from "@splayflo/wire";
import { API_BASE } from "@/components/Flow/apiBase";
import { fetchJsonWithDeadline } from "@/components/Flow/media/fetchJsonWithDeadline";
import { WEB_PAGE_DEADLINES } from "@/components/Flow/webPage/constants";
import type { PageRequestDeps } from "@/components/Flow/webPage/types";
import { museSession } from "@/session/museSession";
import { personHeaders } from "@/session/personHeaders";
import { sendAcrossSignIn } from "@/session/sendAcrossSignIn";

/**
 * `DELETE /api/muse/pages/:id`: takes the page down (a page already gone
 * answers 204 too). Waits across a sign-in, with the person header and
 * `WEB_PAGE_DEADLINES.unpublishMs` on each send. True on 204; never rejects.
 */
export async function unpublishPage(
  pageId: string,
  deps: PageRequestDeps = {}
): Promise<boolean> {
  const fetchFn = deps.fetchFn ?? ((url, init) => fetch(url, init));
  const session = deps.session ?? museSession;
  const reply = await sendAcrossSignIn({
    session,
    signal: undefined,
    send: (requestSignal, attempt) =>
      fetchJsonWithDeadline({
        fetchFn,
        url: `${API_BASE}${PAGES_PATH}${pageId}`,
        init: {
          method: "DELETE",
          headers: personHeaders(session.tabPersonId()),
        },
        deadlineMs: WEB_PAGE_DEADLINES.unpublishMs,
        signal: requestSignal,
        unauthorizedAtHeaders: attempt !== undefined,
      }),
    refused: (answer) => answer.ok && answer.status === 401,
  });
  return reply?.ok === true && reply.status === 204;
}
