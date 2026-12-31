import { createHash } from "node:crypto";
import {
  AGENT_MCP_PATH,
  AGENT_OAUTH_ISSUER_PATH,
  AGENT_OAUTH_SCOPE,
} from "@/constants/agentHttp";

export const AGENT_CLIENT_ID = "muse-codex";
export const AGENT_CLIENT_NAME = "Codex CLI";
export const AGENT_CALLBACK_URL = "http://127.0.0.1/callback";
export const AGENT_SCOPE = AGENT_OAUTH_SCOPE;
export const AGENT_SCOPES = [AGENT_SCOPE, "offline_access"];
export const AGENT_GRANT_TYPES = ["authorization_code", "refresh_token"];
export const AGENT_ACCESS_PREFIX = "muse_at_";
export const AGENT_REFRESH_PREFIX = "muse_rt_";
export const AUTH_BASE_PATH = AGENT_OAUTH_ISSUER_PATH;
export const MAX_AGENT_OAUTH_INPUT_BYTES = 16_384;
export const AGENT_CODE_LIFETIME_SECONDS = 600;

export type AgentOAuthOptions = true | { accessTokenExpiresIn?: number };

export function normalizeAgentLabel(input: string): string | null {
  const label = input.trim();
  return label.length > 0 && label.length <= 64 && !/\p{Cc}/u.test(input)
    ? label
    : null;
}

/** Require configured HTTPS or the numeric loopback address in isolated runs. */
export function agentOAuthOrigin(baseURL: string): string {
  const url = new URL(baseURL);
  if (
    url.href !== `${url.origin}/` ||
    (url.protocol !== "https:" &&
      !(url.protocol === "http:" && url.hostname === "127.0.0.1"))
  ) {
    throw new Error(
      "Muse agent OAuth requires an HTTPS origin or HTTP loopback"
    );
  }
  return url.origin;
}

export function agentOAuthResource(origin: string): string {
  return `${origin}${AGENT_MCP_PATH}`;
}

/** Use the same one-way format in provider storage and bearer verification. */
export function hashAgentOAuthValue(value: string): string {
  return createHash("sha256").update(value).digest("base64url");
}

export function agentOAuthCallbacks(resource: string): string[] {
  // Codex CLI's callback-specific mode uses the first nine SHA-256 bytes of
  // the complete MCP URL, encoded as twelve base64url characters.
  return [
    AGENT_CALLBACK_URL,
    `${AGENT_CALLBACK_URL}/${hashAgentOAuthValue(resource).slice(0, 12)}`,
  ];
}
