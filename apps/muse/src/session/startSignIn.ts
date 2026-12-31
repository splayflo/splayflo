import { isRecord } from "@splayflo/flow";
import { API_BASE } from "@/components/Flow/apiBase";
import { fetchJsonWithDeadline } from "@/components/Flow/media/fetchJsonWithDeadline";
import { SIGN_IN_ERROR_PATH, SIGN_IN_REQUEST_MS } from "./constants";
import { personHeaders } from "./personHeaders";
import { signInCallbackUrl } from "./signInCallbackUrl";
import type { FetchFn, LeaveResult } from "./types";

type StartSignInArgs = {
  fetchFn: FetchFn;
  /** The tab's person, when it has one; the gate ignores it on this route. */
  personId: string | null;
  /** The page's address now. Google sends the browser back to its path and query. */
  href: string;
  /** Makes the pending canvas saves and says if one failed (`storage.idle`). */
  idle: () => Promise<{ failed: boolean }>;
  /** Leave without the wait: the person chose "Leave anyway". */
  skipSave?: boolean;
  assign: (url: string) => void;
};

/**
 * "Sign in with Google": asks Better Auth for Google's address, makes the
 * canvas saves, and goes there. A deadline that runs out, or any answer
 * but 200 with a `url` (the rehearsal has no Google client and gets 404),
 * is "failed", and the page stays. A canvas save that failed is "unsaved": the
 * page stays until the person leaves anyway.
 */
export async function startSignIn({
  fetchFn,
  personId,
  href,
  idle,
  skipSave = false,
  assign,
}: StartSignInArgs): Promise<LeaveResult> {
  const reply = await fetchJsonWithDeadline({
    fetchFn,
    url: `${API_BASE}/api/auth/sign-in/social`,
    init: {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...personHeaders(personId),
      },
      body: JSON.stringify({
        provider: "google",
        callbackURL: signInCallbackUrl(href),
        errorCallbackURL: SIGN_IN_ERROR_PATH,
      }),
    },
    deadlineMs: SIGN_IN_REQUEST_MS,
  });
  const url =
    reply.ok && reply.status === 200 && isRecord(reply.payload)
      ? reply.payload.url
      : undefined;
  if (typeof url !== "string" || url === "") {
    return "failed";
  }
  if (!skipSave && (await idle()).failed) {
    return "unsaved";
  }
  assign(url);
  return "left";
}
