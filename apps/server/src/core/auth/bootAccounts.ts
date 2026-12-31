import { runMigrations } from "@/core/db/runMigrations";
import type { AppDatabase } from "@/core/db/types";
import { readAllowedOrigins } from "@/utils/readAllowedOrigins";
import type { AgentOAuthOptions } from "./agentOAuthConfig";
import { assertProductionConfig } from "./assertProductionConfig";
import {
  type AllowedEmailsStore,
  createAllowedEmailsStore,
} from "./createAllowedEmailsStore";
import { type Auth, createAuth } from "./createAuth";
import { createLocalOwner } from "./createLocalOwner";
import { ensureDevUser } from "./ensureDevUser";
import { type AuthEnv, readAuthEnv } from "./readAuthEnv";

export type BootedAccounts = {
  env: AuthEnv;
  allowed: AllowedEmailsStore;
  auth: Auth;
  /** `ALLOWED_ORIGINS` as read, checked in production; the server's CORS list comes from it. */
  allowedOrigins: string[] | undefined;
};

/**
 * The boot step this phase adds, shared by the server's main block and the
 * people command; none of it runs at import. In order: the migrations (after
 * the boot SQL `core/db` ran at import), the production configuration
 * checks, Better Auth, awaited, since Better Auth reports a missing
 * production secret only there, and the development user when the
 * development identity is on. The job store is not part of it, so the
 * people command never takes the store's owner lock.
 */
export async function bootAccounts(deps: {
  db: AppDatabase;
  env: Record<string, string | undefined>;
  now: () => number;
  agentOAuth?: AgentOAuthOptions;
  standalone?: { databasePath: string; origin: string };
}): Promise<BootedAccounts> {
  runMigrations(deps.db);
  const configured = readAuthEnv(deps.env);
  const allowedOrigins = readAllowedOrigins(deps.env);
  assertProductionConfig(configured, allowedOrigins, deps.env.MUSE_WORLD);
  const store = createAllowedEmailsStore(deps.db);
  const localOwner =
    deps.standalone &&
    createLocalOwner({
      ...deps.standalone,
      db: deps.db,
      now: deps.now,
      env: configured,
      allowed: store,
    });
  const env = localOwner?.env ?? configured;
  const allowed = localOwner?.allowed ?? store;
  const auth = createAuth({
    db: deps.db,
    env,
    allowed,
    agentOAuth: deps.agentOAuth,
    localOwner,
  });
  await auth.$context;
  if (env.devIdentity) {
    ensureDevUser(deps.db, deps.now);
  }
  return { env, allowed, auth, allowedOrigins };
}
