import { verifyOAuthQueryParams } from "@better-auth/oauth-provider";
import {
  AGENT_AUTHORIZATION_METADATA_PATH,
  AGENT_AUTHORIZE_PATH,
  AGENT_CONSENT_PATH,
  AGENT_TOKEN_PATH,
} from "@/constants/agentHttp";
import type { AppDatabase } from "@/core/db/types";
import type { AgentActor } from "@/domains/muse/agentAccess/types";
import {
  AGENT_CLIENT_ID,
  AGENT_CLIENT_NAME,
  AGENT_CODE_LIFETIME_SECONDS,
  AGENT_GRANT_TYPES,
  AGENT_SCOPE,
  AGENT_SCOPES,
  AUTH_BASE_PATH,
  agentOAuthCallbacks,
  hashAgentOAuthValue,
  MAX_AGENT_OAUTH_INPUT_BYTES,
  normalizeAgentLabel,
} from "./agentOAuthConfig";
import {
  agentConsentPage,
  oauthError,
  oauthRedirect,
  oauthResponseUrl,
} from "./agentOAuthResponse";
import { createAgentOAuthStore } from "./createAgentOAuthStore";
import type { AllowedEmailsStore } from "./createAllowedEmailsStore";
import type { Auth } from "./createAuth";

type OAuthDeps = {
  auth: Auth;
  db: AppDatabase;
  allowed: AllowedEmailsStore;
  storeId: string;
  now: () => number;
};

const LOOPBACK_CALLBACK =
  /^http:\/\/127\.0\.0\.1(?::[0-9]{1,5})?(\/callback(?:\/[A-Za-z0-9_-]{12})?)$/;
const PKCE_CHALLENGE = /^[A-Za-z0-9_-]{43}$/;
const PKCE_VERIFIER = /^[A-Za-z0-9._~-]{43,128}$/;
const PUBLIC_AUTHORIZATION_PARAMS = [
  "client_id",
  "redirect_uri",
  "response_type",
  "scope",
  "state",
  "resource",
  "code_challenge",
  "code_challenge_method",
];

function callbackUrl(
  raw: string | null,
  registered: readonly string[]
): URL | null {
  const path = raw && LOOPBACK_CALLBACK.exec(raw)?.[1];
  if (!(raw && path && registered.includes(`http://127.0.0.1${path}`))) {
    return null;
  }
  const callback = URL.parse(raw);
  return callback?.port === "0" ? null : callback;
}

function requestScopes(raw: string): string[] {
  return raw.split(" ").filter(Boolean);
}

function validScopes(scopes: string[]): boolean {
  return (
    scopes.includes(AGENT_SCOPE) &&
    scopes.every((scope) => AGENT_SCOPES.includes(scope))
  );
}

function authorizeParams(
  query: URLSearchParams,
  resource: string,
  registered: readonly string[]
): URLSearchParams | null {
  if (
    query.get("client_id") !== AGENT_CLIENT_ID ||
    query.get("response_type") !== "code" ||
    query.get("code_challenge_method") !== "S256" ||
    !PKCE_CHALLENGE.test(query.get("code_challenge") ?? "") ||
    !callbackUrl(query.get("redirect_uri"), registered) ||
    !query.get("state") ||
    query.get("resource") !== resource ||
    PUBLIC_AUTHORIZATION_PARAMS.some((name) => query.getAll(name).length > 1)
  ) {
    return null;
  }
  const scopes = requestScopes(query.get("scope") ?? AGENT_SCOPES.join(" "));
  if (!validScopes(scopes)) {
    return null;
  }
  const params = new URLSearchParams();
  for (const name of PUBLIC_AUTHORIZATION_PARAMS) {
    const value = query.get(name);
    if (value !== null) {
      params.set(name, value);
    }
  }
  params.set("scope", [...new Set(scopes)].join(" "));
  params.set("prompt", "consent");
  return params;
}

async function readForm(request: Request): Promise<URLSearchParams | null> {
  const contentType = request.headers
    .get("content-type")
    ?.split(";", 1)[0]
    ?.toLowerCase();
  if (contentType !== "application/x-www-form-urlencoded" || !request.body) {
    return null;
  }
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let length = 0;
  let form = "";
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) {
        break;
      }
      length += next.value.length;
      if (length > MAX_AGENT_OAUTH_INPUT_BYTES) {
        await reader.cancel();
        return null;
      }
      form += decoder.decode(next.value, { stream: true });
    }
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
  const params = new URLSearchParams(form + decoder.decode());
  return new Set(params.keys()).size === params.size ? params : null;
}

/** The OAuth edge translates only the public agent routes into provider calls. */
export function createAgentOAuth({
  auth,
  db,
  allowed,
  storeId,
  now,
}: OAuthDeps) {
  const provider = auth.agentOAuth;
  if (!provider) {
    return undefined;
  }
  const { origin, resource, handle, withConsent, withExchange } = provider;
  const issuer = `${origin}${AUTH_BASE_PATH}`;
  const registeredCallbacks = agentOAuthCallbacks(resource);
  const store = createAgentOAuthStore({ db, allowed, storeId, resource, now });

  function nativeRequest(
    incoming: Request,
    nativePath: string,
    {
      content,
      cookie = false,
    }: {
      content?: URLSearchParams | Record<string, unknown>;
      cookie?: boolean;
    } = {}
  ): Request {
    const headers = new Headers();
    const realIp = incoming.headers.get("x-real-ip");
    if (realIp) {
      headers.set("x-real-ip", realIp);
    }
    const sessionCookie = cookie ? incoming.headers.get("cookie") : null;
    if (sessionCookie) {
      headers.set("cookie", sessionCookie);
    }
    if (content && !(content instanceof URLSearchParams)) {
      headers.set("content-type", "application/json");
    }
    if (cookie && incoming.method === "POST") {
      headers.set("origin", origin);
    }
    headers.set("accept", "application/json");
    return new Request(`${issuer}${nativePath}`, {
      headers,
      method: incoming.method,
      body:
        content instanceof URLSearchParams
          ? content
          : content && JSON.stringify(content),
    });
  }

  async function authorize(request: Request, url: URL): Promise<Response> {
    if (url.search.length > MAX_AGENT_OAUTH_INPUT_BYTES) {
      return oauthError("invalid_request");
    }
    const params = authorizeParams(
      url.searchParams,
      resource,
      registeredCallbacks
    );
    if (!params) {
      return oauthError("invalid_request");
    }
    const result = await handle(
      nativeRequest(request, `/oauth2/authorize?${params}`, { cookie: true })
    );
    const location = await oauthResponseUrl(result, origin);
    if (
      !location ||
      location.origin !== origin ||
      location.pathname !== AGENT_CONSENT_PATH
    ) {
      return oauthError(
        "authorization_unavailable",
        result.status === 429 ? 429 : 400
      );
    }
    return oauthRedirect(location.href, result.headers);
  }

  async function consent(request: Request, url: URL): Promise<Response> {
    const form = request.method === "POST" ? await readForm(request) : null;
    const query =
      request.method === "GET" ? url.search.slice(1) : form?.get("oauth_query");
    if (
      !query ||
      query.length > MAX_AGENT_OAUTH_INPUT_BYTES ||
      !(await verifyOAuthQueryParams(query, (await auth.$context).secret))
    ) {
      return oauthError("invalid_request");
    }
    const signed = new URLSearchParams(query);
    const params = authorizeParams(signed, resource, registeredCallbacks);
    const expiresAt = Number(signed.get("exp")) * 1000;
    const sessionId = signed.get("ba_pl");
    const goal = signed.get("sig");
    const callback = callbackUrl(
      signed.get("redirect_uri"),
      registeredCallbacks
    );
    if (
      !(params && goal && callback && Number.isSafeInteger(expiresAt)) ||
      expiresAt <= now()
    ) {
      return oauthError("invalid_request");
    }
    const { response: session, headers } = await auth.api.getSession({
      headers: request.headers,
      returnHeaders: true,
    });
    if (
      session &&
      (!store.hasStanding(session.user.id) || session.session.impersonatedBy)
    ) {
      return oauthError("access_denied", 403);
    }
    if (sessionId && session?.session.id !== sessionId) {
      return oauthError("access_denied", 403);
    }
    if (
      !session &&
      auth.localOwner &&
      (request.method === "GET" || form?.get("action") === "sign-in")
    ) {
      // Only verified, public parameters. After login the browser must start
      // authorize again to bind a fresh consent to the new session.
      return oauthRedirect(
        `${origin}/flow#authorize=${encodeURIComponent(params.toString())}`,
        headers
      );
    }
    const reference = hashAgentOAuthValue(goal);
    if (request.method === "GET") {
      // A signed login redirect has no session. Resume authorize to bind it
      // before rendering any consent buttons if someone has just signed in.
      if (session && !sessionId) {
        return oauthRedirect(
          `${origin}${AGENT_AUTHORIZE_PATH}?${params}`,
          headers
        );
      }
      return agentConsentPage(
        session && auth.localOwner
          ? { name: session.user.name }
          : (session?.user ?? { signIn: true }),
        query,
        headers,
        `${AGENT_CLIENT_NAME} · ${reference.slice(0, 6)}`,
        session
          ? store
              .rotationChoices(session.user.id, reference)
              .map(({ option }) => option)
          : []
      );
    }
    const action = form?.get("action");
    if (!session) {
      if (action === "cancel") {
        callback.searchParams.set("error", "access_denied");
        callback.searchParams.set("state", signed.get("state") ?? "");
        callback.searchParams.set("iss", issuer);
        return oauthRedirect(callback.href, headers);
      }
      if (action !== "sign-in") {
        return oauthError("access_denied", 403);
      }
      // Let the same Google sign-in endpoint continue to the validated
      // authorization request with its normal CSRF/state handling.
      const login = await handle(
        nativeRequest(request, "/sign-in/social", {
          cookie: true,
          content: {
            provider: "google",
            callbackURL: `${origin}${AGENT_AUTHORIZE_PATH}?${params}`,
            errorCallbackURL: `${origin}/flow`,
            disableRedirect: true,
          },
        })
      );
      const destination = await oauthResponseUrl(login, origin);
      return destination?.origin === "https://accounts.google.com"
        ? oauthRedirect(destination.href, login.headers)
        : oauthError("sign_in_unavailable", 503);
    }
    if (
      !sessionId ||
      (action !== "approve" &&
        action !== "connect" &&
        action !== "rotate" &&
        action !== "connect-library" &&
        action !== "cancel")
    ) {
      return oauthError("invalid_request");
    }
    // Older pages submit "approve" or "connect-library" with no label.
    const libraryAccess = action === "connect-library";
    const accepted = action !== "cancel";
    const personId = session.user.id;
    const label =
      action === "connect" || (libraryAccess && form?.has("label"))
        ? normalizeAgentLabel(form?.get("label") ?? "")
        : undefined;
    if (label === null) {
      return oauthError("invalid_label");
    }
    const replaceReference =
      action === "rotate"
        ? store
            .rotationChoices(personId, reference)
            .find(({ option }) => option.key === form?.get("replace_reference"))
            ?.reference
        : undefined;
    if (action === "rotate" && !replaceReference) {
      return oauthError("access_denied", 403);
    }
    if (
      !store.decide({
        id: reference,
        personId,
        accepted,
        label,
        replaceReference,
        libraryAccess,
        canvasOperations:
          libraryAccess && form?.get("canvas_operations") === "allow",
        execution:
          libraryAccess &&
          form?.get("canvas_operations") === "allow" &&
          form?.get("execution") === "allow",
        expiresAt: expiresAt + AGENT_CODE_LIFETIME_SECONDS * 1000,
      })
    ) {
      return oauthError("consent_already_decided", 409);
    }
    const result = await withConsent({ personId, sessionId, reference }, () =>
      handle(
        nativeRequest(request, "/oauth2/consent", {
          cookie: true,
          content: { accept: accepted, oauth_query: query },
        })
      )
    );
    const location = await oauthResponseUrl(result, origin);
    if (
      !location ||
      location.origin !== callback.origin ||
      location.pathname !== callback.pathname ||
      location.searchParams.get("iss") !== issuer ||
      location.searchParams.get("state") !== signed.get("state")
    ) {
      return oauthError("authorization_unavailable");
    }
    return oauthRedirect(location.href, result.headers);
  }

  async function token(request: Request): Promise<Response> {
    const form = await readForm(request);
    if (!form || form.get("client_id") !== AGENT_CLIENT_ID) {
      return oauthError("invalid_client");
    }
    if (form.has("resource") && form.get("resource") !== resource) {
      return oauthError("invalid_target");
    }
    if (
      form.has("scope") &&
      !validScopes(requestScopes(form.get("scope") ?? ""))
    ) {
      return oauthError("invalid_scope");
    }
    // The provider checks this against its authorization-code or refresh
    // grant. Passing it consistently also makes opaque access-token rows
    // retain the exact MCP audience when a client omits the token parameter.
    form.set("resource", resource);
    const grant = form.get("grant_type");
    const refresh = grant === "refresh_token";
    if (
      !refresh &&
      (grant !== "authorization_code" ||
        !callbackUrl(form.get("redirect_uri"), registeredCallbacks) ||
        !PKCE_VERIFIER.test(form.get("code_verifier") ?? ""))
    ) {
      return oauthError("invalid_grant");
    }
    const actor = refresh
      ? store.resolveActor(form.get("refresh_token") ?? "", "refresh")
      : null;
    if (refresh && actor === null) {
      return oauthError("invalid_grant");
    }
    let approval: { personId: string; reference: string } | undefined;
    const confirm = (personId: string, reference: string) => {
      if (!store.consentAccepted(personId, reference)) {
        return false;
      }
      approval = { personId, reference };
      return true;
    };
    const result = await withExchange({ confirm }, () =>
      handle(nativeRequest(request, "/oauth2/token", { content: form }))
    );
    if (!result.ok) {
      return oauthError(
        result.status === 429 ? "slow_down" : "invalid_grant",
        result.status === 429 ? 429 : 400
      );
    }
    const bound = actor
      ? store.stillActive(actor)
      : approval && store.activate(approval.personId, approval.reference);
    if (!bound) {
      return oauthError("invalid_grant");
    }
    return result;
  }

  return {
    setup: { clientId: AGENT_CLIENT_ID, endpoint: resource },
    async verify(request: Request): Promise<AgentActor | null> {
      const header = request.headers.get("authorization") ?? "";
      const value = /^Bearer ([A-Za-z0-9_]+)$/i.exec(header)?.[1];
      return value ? store.resolveActor(value, "access") : null;
    },
    async handle(request: Request): Promise<Response> {
      const url = new URL(request.url);
      const key = `${request.method} ${url.pathname}`;
      switch (key) {
        case `GET ${AGENT_AUTHORIZATION_METADATA_PATH}`:
          return Response.json({
            issuer,
            authorization_endpoint: `${origin}${AGENT_AUTHORIZE_PATH}`,
            token_endpoint: `${origin}${AGENT_TOKEN_PATH}`,
            response_types_supported: ["code"],
            grant_types_supported: AGENT_GRANT_TYPES,
            token_endpoint_auth_methods_supported: ["none"],
            code_challenge_methods_supported: ["S256"],
            scopes_supported: AGENT_SCOPES,
            authorization_response_iss_parameter_supported: true,
          });
        case `GET ${AGENT_AUTHORIZE_PATH}`:
          return authorize(request, url);
        case `POST ${AGENT_CONSENT_PATH}`:
          if (request.headers.get("origin") !== origin) {
            return oauthError("access_denied", 403);
          }
          return consent(request, url);
        case `GET ${AGENT_CONSENT_PATH}`:
          return consent(request, url);
        case `POST ${AGENT_TOKEN_PATH}`:
          return token(request);
        default:
          return oauthError("not_found", 404);
      }
    },
  };
}

export type AgentOAuth = NonNullable<ReturnType<typeof createAgentOAuth>>;
