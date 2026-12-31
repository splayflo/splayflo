import { createHmac } from "node:crypto";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { admin } from "better-auth/plugins";
import { AGENT_AUTHORIZATION_METADATA_PATH } from "@/constants/agentHttp";
import * as schema from "@/core/db/schema";
import type { AppDatabase } from "@/core/db/types";
import { logEvent } from "@/core/logEvent";
import { type AgentOAuthOptions, AUTH_BASE_PATH } from "./agentOAuthConfig";
import { NOT_INVITED_CODE } from "./constants";
import { createAgentOAuthProvider } from "./createAgentOAuthProvider";
import type { AllowedEmailsStore } from "./createAllowedEmailsStore";
import type { LocalOwner } from "./createLocalOwner";
import type { AuthEnv } from "./readAuthEnv";

type AuthDeps = {
  db: AppDatabase;
  env: AuthEnv;
  allowed: AllowedEmailsStore;
  agentOAuth?: AgentOAuthOptions;
  localOwner?: LocalOwner;
};

function hasGoogle(env: AuthEnv): boolean {
  return (
    env.googleClientId !== undefined && env.googleClientSecret !== undefined
  );
}

function buildAuth({ db, env, allowed, agentOAuth, localOwner }: AuthDeps) {
  const provider =
    agentOAuth && env.baseURL && env.secret && !env.devIdentity
      ? createAgentOAuthProvider({ baseURL: env.baseURL, options: agentOAuth })
      : undefined;
  const adapter = drizzleAdapter(db, {
    provider: "sqlite",
    usePlural: true,
    schema,
  });
  const auth = betterAuth({
    baseURL: env.baseURL,
    secret: env.secret,
    // Pin standalone signing even when a hosted BETTER_AUTH_SECRETS keyring
    // exists in the launch environment. Public registration stays disabled.
    ...(localOwner && {
      secrets: [{ version: 1, value: localOwner.env.secret }],
      emailAndPassword: {
        enabled: true,
        disableSignUp: true,
        minPasswordLength: 12,
        maxPasswordLength: 128,
      },
    }),
    database: provider?.wrapAdapter(adapter) ?? adapter,
    socialProviders:
      env.googleClientId === undefined || env.googleClientSecret === undefined
        ? {}
        : {
            google: {
              clientId: env.googleClientId,
              clientSecret: env.googleClientSecret,
              // A person with several Google accounts picks one.
              prompt: "select_account",
            },
          },
    // Roles admin and user; new accounts are user until the sign-up rule
    // copies the allowed entry's role.
    plugins: provider ? [admin(), provider.plugin] : [admin()],
    // Return to the sign-in screen if OAuth fails before reading its state.
    onAPIError:
      env.baseURL === undefined ? {} : { errorURL: `${env.baseURL}/flow` },
    account: { encryptOAuthTokens: true },
    advanced: {
      // Browsers send cookies across ports. Keep the owner session off the
      // CLI callback (/callback) and avoid collisions between local installs
      // even when an ephemeral listener changes port after restart.
      ...(localOwner && {
        defaultCookieAttributes: { path: "/api" },
        cookiePrefix: localOwner.env.baseURL.startsWith("https:")
          ? "muse-local"
          : `muse-local-${createHmac("sha256", localOwner.env.secret).update("muse-local-cookie-prefix").digest("hex").slice(0, 24)}`,
      }),
      // Read one client address supplied by the reverse proxy.
      ipAddress: { ipAddressHeaders: ["x-real-ip"] },
      // Standalone installations keep cookies scoped to the current host.
      crossSubDomainCookies:
        env.cookieDomain === undefined
          ? { enabled: false }
          : { enabled: true, domain: env.cookieDomain },
    },
    // Enforce the invitation before writing the user and account records.
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const entry = allowed.get(user.email);
            if (entry === null) {
              throw new APIError("FORBIDDEN", {
                code: NOT_INVITED_CODE,
                message: "This email is not invited to SplayFlo.",
              });
            }
            return { data: { ...user, role: entry.role } };
          },
        },
      },
    },
    // Sessions keep Better Auth's defaults (7 days, renewed at most once a
    // day), and its cookie cache stays off, so a ban counts on the next
    // request.
  });
  return {
    ...auth,
    localOwner,
    agentOAuth: provider && { ...provider, handle: auth.handler },
    handler(request: Request) {
      if (localOwner) {
        return localOwner.handle(request, {
          hash: async (password) =>
            (await auth.$context).password.hash(password),
          signIn: (body) => auth.api.signInEmail({ body, asResponse: true }),
          signOut: auth.handler,
        });
      }
      if (provider) {
        const path = new URL(request.url).pathname;
        try {
          // Public agent OAuth has its own entry points and checks.
          const normalized = decodeURIComponent(path)
            .replace(/\/{2,}/g, "/")
            .toLowerCase();
          if (
            normalized.startsWith(`${AUTH_BASE_PATH}/oauth2`) ||
            normalized.startsWith(
              `${AUTH_BASE_PATH}/.well-known/oauth-authorization-server`
            ) ||
            normalized.startsWith(AGENT_AUTHORIZATION_METADATA_PATH)
          ) {
            return Promise.resolve(new Response(null, { status: 404 }));
          }
        } catch {
          return Promise.resolve(new Response(null, { status: 400 }));
        }
      }
      return auth.handler(request);
    },
  };
}

export type Auth = ReturnType<typeof buildAuth>;

/**
 * Better Auth inside the server, on the app's database. The caller awaits
 * `auth.$context` at boot: Better Auth reports a missing production secret
 * only there.
 */
export function createAuth(deps: AuthDeps): Auth {
  if (!(deps.localOwner || hasGoogle(deps.env))) {
    logEvent(
      "WARNING",
      "auth: Google sign-in is off: GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are not both set"
    );
  }
  return buildAuth(deps);
}
