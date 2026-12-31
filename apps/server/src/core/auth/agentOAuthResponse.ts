import { AGENT_CONSENT_PATH } from "@/constants/agentHttp";
import consentStyles from "./agentConsent.css" with { type: "text" };

const PRIVATE_HEADERS = {
  "cache-control": "no-store",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
};

export function oauthError(error: string, status = 400): Response {
  return Response.json({ error }, { status, headers: PRIVATE_HEADERS });
}

export function oauthRedirect(
  location: string,
  cookieHeaders?: Headers
): Response {
  const headers = new Headers({ ...PRIVATE_HEADERS, location });
  for (const cookie of cookieHeaders?.getSetCookie() ?? []) {
    headers.append("set-cookie", cookie);
  }
  return new Response(null, { status: 303, headers });
}

function htmlEscape(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

type RotationOption = {
  id: string;
  key: string;
  label: string;
  libraryAccess: boolean;
  canvasOperations: boolean;
  execution: boolean;
};

function rotationOption(agent: RotationOption): string {
  const permissions = agent.libraryAccess
    ? [
        "entire library",
        ...(agent.canvasOperations ? ["management"] : []),
        ...(agent.execution ? ["billable runs"] : []),
      ].join(", ")
    : "individual canvases";
  return `<option value="${htmlEscape(agent.key)}">${htmlEscape(agent.id.slice(-6))} · ${htmlEscape(agent.label)} · ${permissions}</option>`;
}

export function agentConsentPage(
  page: { email?: string; name: string } | { signIn: true },
  query: string,
  cookies: Headers,
  defaultLabel: string,
  agents: RotationOption[]
): Response {
  const signedIn = "name" in page;
  const title = signedIn
    ? "Connect Codex CLI to Muse"
    : "Sign in to connect Codex CLI";
  const identity = signedIn
    ? `${page.name.trim() ? `<bdi class="name">${htmlEscape(page.name)}</bdi>` : ""}${page.email ? `<bdi class="email">${htmlEscape(page.email)}</bdi>` : ""}`
    : "<p>Choose your account when you sign in with Google.</p>";
  const interaction = `<input type="hidden" name="oauth_query" value="${htmlEscape(query)}">`;
  const cancel =
    '<button type="submit" name="action" value="cancel" formnovalidate>Cancel</button>';
  const replace = agents.length
    ? `<form method="post" action="${AGENT_CONSENT_PATH}">
  ${interaction}
  <div class="permissions">
    <h2>Replace credentials</h2>
    <p>Keep this agent’s name, permissions and history. Its old credentials stop working when the new login succeeds.</p>
  </div>
  <label>Existing agent
    <select name="replace_reference" required>
      <option value="" selected disabled>Choose an agent</option>
      ${agents.map(rotationOption).join("")}
    </select>
  </label>
  <button type="submit" name="action" value="rotate">Replace credentials</button>
</form>`
    : "";
  const actions = signedIn
    ? `<form method="post" action="${AGENT_CONSENT_PATH}">
  ${interaction}
  <label>Agent name
    <input type="text" name="label" required maxlength="64" pattern=".*\\S.*" autocomplete="off" value="${htmlEscape(defaultLabel)}">
  </label>
  <div class="permissions">
    <h2>Individual canvases</h2>
    <p>No canvas access yet. Share individual canvases in Muse under Agent connections.</p>
  </div>
  <button class="primary" type="submit" name="action" value="connect">Connect</button>
  ${cancel}
  <div class="permissions">
    <h2>Entire library</h2>
    <p>With library access, Codex can find and open every synced canvas in your Muse account, including future canvases. It can edit supported cards and wires on canvases ready for editing.</p>
  </div>
  <label><input type="checkbox" name="canvas_operations" value="allow"> Also manage canvases, transfer original media and restore History. Management includes creating, renaming, copying, importing, exporting and deleting canvases.</label>
  <label><input type="checkbox" name="execution" value="allow"> Also allow explicit generation requests, including billable runs, and generation controls. Requires canvas management.</label>
  <button type="submit" name="action" value="connect-library">Connect entire library</button>
</form>${replace}`
    : `<form method="post" action="${AGENT_CONSENT_PATH}">
  ${interaction}
  ${cancel}
  <button class="primary" type="submit" name="action" value="sign-in">Sign in with Google</button>
</form>`;
  const headers = new Headers({
    ...PRIVATE_HEADERS,
    // Same-origin form navigations must retain Origin while the signed
    // authorization query stays out of the referrer.
    "referrer-policy": "strict-origin",
    "content-type": "text/html; charset=utf-8",
    "content-security-policy":
      "default-src 'none'; script-src 'none'; frame-ancestors 'none'; form-action 'self' https://accounts.google.com http://127.0.0.1:*; base-uri 'none'; style-src 'unsafe-inline'; font-src 'self'; img-src 'self'",
  });
  for (const cookie of cookies.getSetCookie()) {
    headers.append("set-cookie", cookie);
  }
  return new Response(
    `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark"><title>${title}</title>
<style>${consentStyles}</style></head>
<body>
<header class="brand"><span class="mark" aria-hidden="true"></span>Muse</header>
<main aria-label="Connect Codex CLI to Muse">
<section class="node account" aria-labelledby="account-label">
  <p class="label" id="account-label">Muse account</p>
  <div class="person">
    <span class="account-mark" aria-hidden="true"></span>
    <div class="identity">${identity}</div>
  </div>
</section>
<div class="wire" aria-hidden="true">
  <svg viewBox="0 0 100 100" preserveAspectRatio="none" fill="none"><path d="M0 100H40Q50 100 50 90V10Q50 0 60 0H100" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>
</div>
<section class="node request" aria-labelledby="request-title">
  <header class="request-header">
    <svg class="terminal" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="3"/><path d="m6 9 3 3-3 3m7 0h4"/></svg>
    <p class="label">Agent connection</p>
    <h1 id="request-title">${signedIn ? "Connect Codex CLI" : "Sign in to connect Codex CLI"}</h1>
  </header>
  ${signedIn ? '<div class="permissions"><p>Codex chats using this connection share its permissions, even after you sign out. Disconnect it anytime in Muse under Agent connections.</p></div>' : ""}
  ${actions}
</section></main></body></html>`,
    { headers }
  );
}

export async function oauthResponseUrl(
  response: Response,
  origin: string
): Promise<URL | null> {
  const redirect = response.headers.get("location");
  if (redirect) {
    return new URL(redirect, origin);
  }
  if (!response.ok) {
    return null;
  }
  try {
    const body: unknown = await response.json();
    return typeof body === "object" &&
      body !== null &&
      "url" in body &&
      typeof body.url === "string"
      ? new URL(body.url, origin)
      : null;
  } catch {
    return null;
  }
}
