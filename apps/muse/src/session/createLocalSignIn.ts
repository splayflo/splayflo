import { isRecord } from "@splayflo/flow";
import { atom } from "nanostores";
import { fetchJsonWithDeadline } from "@/components/Flow/media/fetchJsonWithDeadline";
import { SIGN_IN_REQUEST_MS } from "./constants";
import { personHeaders } from "./personHeaders";
import type { FetchFn, LeaveOptions, LeaveResult } from "./types";

type LocalSignInDeps = {
  fetchFn: FetchFn;
  href: () => string;
  assign: (url: string) => void;
  reload: () => void;
  idle: () => Promise<{ failed: boolean }>;
  tabPersonId: () => string | null;
};

type Credentials = {
  username: string;
  password: string;
  rememberMe: boolean;
};

export type LocalSignInResult =
  | LeaveResult
  | "invalid"
  | "denied"
  | "invalid-setup"
  | "already-created"
  | "limited";

/** Local access uses the normal session cookie. Only this page sees the setup secret. */
export function createLocalSignIn({
  fetchFn,
  href,
  assign,
  reload,
  idle,
  tabPersonId,
}: LocalSignInDeps) {
  const $mode = atom<"sign-in" | "setup" | "authorize">("sign-in");
  let setupToken: string | undefined;
  let consentQuery: string | undefined;

  function readFragment() {
    const { hash, pathname, search } = new URL(href());
    if (
      pathname !== "/flow" ||
      !(hash.startsWith("#setup=") || hash.startsWith("#authorize="))
    ) {
      return;
    }
    // Remove this entry's fragment before it can enter the router or an
    // update handoff. Keep the existing shell's history markers intact.
    window.history.replaceState(window.history.state, "", pathname + search);
    if (tabPersonId() !== null) {
      return;
    }
    const fragment = new URLSearchParams(hash.slice(1));
    setupToken =
      fragment.size === 1 ? (fragment.get("setup") ?? undefined) : undefined;
    consentQuery = undefined;
    const authorize = fragment.get("authorize");
    if (authorize && fragment.size === 1) {
      // The server verifies the public OAuth parameters again. Treat them
      // strictly as query data, never as a navigation target.
      const params = new URLSearchParams(authorize);
      if (params.get("client_id") && params.get("state")) {
        consentQuery = params.toString();
      }
    }
    $mode.set(
      setupToken !== undefined
        ? "setup"
        : consentQuery
          ? "authorize"
          : "sign-in"
    );
  }
  readFragment();

  function finish() {
    setupToken = undefined;
    $mode.set("sign-in");
    if (!consentQuery) {
      return false;
    }
    assign(`/api/muse/agent/authorize?${consentQuery}`);
    consentQuery = undefined;
    return true;
  }

  async function submit(
    credentials: Credentials,
    signal: AbortSignal,
    options?: LeaveOptions
  ): Promise<LocalSignInResult> {
    const token = setupToken;
    const query = consentQuery;
    // Unlike the trip to Google, the POST itself changes the session.
    // Wait for pending saves before sending it, including on first setup.
    if (!options?.skipSave && (await idle()).failed) {
      return "unsaved";
    }
    if (signal.aborted || token !== setupToken || query !== consentQuery) {
      return "failed";
    }
    const reply = await fetchJsonWithDeadline({
      fetchFn,
      url: "/api/auth/local",
      init: {
        method: "POST",
        mode: "same-origin",
        redirect: "error",
        // Preserve Origin for the server check without sending the page URL.
        referrerPolicy: "strict-origin",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          ...personHeaders(tabPersonId()),
        },
        body: JSON.stringify({ ...credentials, setupToken }),
      },
      deadlineMs: SIGN_IN_REQUEST_MS,
      signal,
    });
    if (
      !reply.ok ||
      signal.aborted ||
      token !== setupToken ||
      query !== consentQuery
    ) {
      return "failed";
    }
    switch (reply.status) {
      case 200:
        if (!isRecord(reply.payload) || reply.payload.ok !== true) {
          return "failed";
        }
        if (!finish()) {
          reload();
        }
        return "left";
      case 400:
        return "invalid";
      case 401:
        return "denied";
      case 403:
      case 409:
        setupToken = undefined;
        $mode.set("sign-in");
        return reply.status === 403 ? "invalid-setup" : "already-created";
      case 429:
        return "limited";
      default:
        return "failed";
    }
  }

  return { $mode, readFragment, finish, submit };
}
