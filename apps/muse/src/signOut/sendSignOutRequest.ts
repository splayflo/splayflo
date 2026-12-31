import { API_BASE } from "@/components/Flow/apiBase";
import { fetchJsonWithDeadline } from "@/components/Flow/media/fetchJsonWithDeadline";
import {
  OFFLINE_SIGN_OUT_HEADER,
  OFFLINE_SIGN_OUT_VERSION,
  SIGN_OUT_REQUEST_MS,
} from "@/session/constants";
import { personHeaders } from "@/session/personHeaders";
import type { FetchFn } from "@/session/types";

/**
 * `POST /api/auth/sign-out`, with the tab's person header: true once a 2xx
 * came back within `SIGN_OUT_REQUEST_MS`, false for any other answer or
 * none.
 */
export async function sendSignOutRequest({
  fetchFn,
  personId,
}: {
  fetchFn: FetchFn;
  personId: string | null;
}): Promise<boolean> {
  const reply = await fetchJsonWithDeadline({
    fetchFn,
    url: `${API_BASE}/api/auth/sign-out`,
    init: {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        [OFFLINE_SIGN_OUT_HEADER]: OFFLINE_SIGN_OUT_VERSION,
        ...personHeaders(personId),
      },
      body: "{}",
    },
    deadlineMs: SIGN_OUT_REQUEST_MS,
  });
  return reply.ok && reply.status >= 200 && reply.status < 300;
}
