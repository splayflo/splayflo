import { logEvent } from "@/core/logEvent";
import { getErrorMessage } from "@/utils/getErrorMessage";
import { DEV_PERSON, SCRIPT_SESSION_LIFETIME_MS } from "./constants";
import type { AllowedEmailsStore } from "./createAllowedEmailsStore";
import type { Auth } from "./createAuth";
import type { Identify, IdentifyResult } from "./types";

type SessionDeps = {
  auth: Auth;
  allowed: AllowedEmailsStore;
  now: () => number;
};

async function identifyBySession(
  deps: SessionDeps,
  request: Request
): Promise<IdentifyResult> {
  // A server-side getSession drops the Set-Cookie of a renewed session unless
  // asked for its headers. The gate copies them onto the response; without
  // that, the 7-day cookie would end 7 days after sign-in however much the
  // person works.
  const { headers, response } = await deps.auth.api.getSession({
    headers: request.headers,
    returnHeaders: true,
  });
  const setCookies = headers.getSetCookie();
  if (response === null) {
    return { kind: "nobody", setCookies };
  }
  const { session, user } = response;
  // getSession does not check bans: the admin plugin checks them only when a
  // session is created.
  if (
    user.banned === true ||
    (deps.auth.localOwner && (session.impersonatedBy || user.role !== "user"))
  ) {
    return { kind: "nobody", setCookies };
  }
  const entry = deps.allowed.get(user.email);
  if (entry === null) {
    return { kind: "nobody", setCookies };
  }
  // Better Auth extends a session that keeps being used, so a minted script
  // session's own end date could move forever; its age cannot.
  const age = deps.now() - session.createdAt.getTime();
  if (entry.kind === "script" && age > SCRIPT_SESSION_LIFETIME_MS) {
    const context = await deps.auth.$context;
    await context.internalAdapter.deleteSession(session.token);
    return { kind: "nobody", setCookies };
  }
  return {
    kind: "person",
    person: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role === "admin" ? "admin" : "user",
      kind: entry.kind,
      mockOnly: entry.mockOnly,
      development: false,
      ...(session.impersonatedBy ? { impersonated: true } : {}),
    },
    setCookies,
  };
}

/**
 * Who sent a request: a person, nobody, or "cannot tell" (a database error,
 * which the gate answers with 503, never 401).
 *
 * With the development identity on, every request is `DEV_PERSON` and no
 * session is read. Otherwise the request's session must belong to an account
 * that is not banned, whose email is still on `allowed_emails`; a script
 * account's session must also be younger than `SCRIPT_SESSION_LIFETIME_MS`,
 * or it is deleted.
 */
export function createIdentify(deps: {
  auth: Auth;
  allowed: AllowedEmailsStore;
  devIdentity: boolean;
  now: () => number;
}): Identify {
  if (deps.devIdentity) {
    return async () => ({ kind: "person", person: DEV_PERSON, setCookies: [] });
  }
  return async (request) => {
    try {
      return await identifyBySession(deps, request);
    } catch (error) {
      logEvent("ERROR", `identify failed: ${getErrorMessage(error)}`);
      return { kind: "unavailable" };
    }
  };
}
