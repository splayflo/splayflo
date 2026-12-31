import { randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { and, eq, isNotNull } from "drizzle-orm";
import { accounts, allowedEmails, users } from "@/core/db/schema";
import type { AppDatabase } from "@/core/db/types";
import { isRecord } from "@/types/typeguards/isRecord";
import { agentOAuthOrigin } from "./agentOAuthConfig";
import type { AllowedEmailsStore } from "./createAllowedEmailsStore";
import { localAuthFiles } from "./localAuthFiles";
import type { AuthEnv } from "./readAuthEnv";

const USERNAME = /^[A-Za-z0-9][A-Za-z0-9_-]{2,31}$/;
const BODY_LIMIT = 4096;
const SETUP_LIFETIME = 30 * 60 * 1000;
const ATTEMPT_WINDOW = 60_000;
const ATTEMPT_LIMIT = 10;

type Credentials = {
  username: string;
  password: string;
  rememberMe: boolean;
  setupToken?: string;
};

type LocalAuth = {
  hash(password: string): Promise<string>;
  signIn(body: {
    email: string;
    password: string;
    rememberMe: boolean;
  }): Promise<Response>;
  signOut(request: Request): Promise<Response>;
};

function localEmail(username: string) {
  return `${username.toLowerCase()}@muse.invalid`;
}

function error(status: number) {
  return Response.json(
    { ok: false },
    { status, headers: { "cache-control": "no-store" } }
  );
}

async function readCredentials(request: Request): Promise<Credentials | null> {
  const type = request.headers
    .get("content-type")
    ?.split(";", 1)[0]
    .trim()
    .toLowerCase();
  if (type !== "application/json" || !request.body) {
    return null;
  }
  const bytes: Uint8Array[] = [];
  let size = 0;
  try {
    for await (const chunk of request.body) {
      size += chunk.byteLength;
      if (size > BODY_LIMIT) {
        return null;
      }
      bytes.push(chunk);
    }
    const value: unknown = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(
        Buffer.concat(bytes, size)
      )
    );
    if (
      !isRecord(value) ||
      Object.keys(value).some(
        (key) =>
          !["username", "password", "rememberMe", "setupToken"].includes(key)
      )
    ) {
      return null;
    }
    const { username, password, rememberMe, setupToken } = value;
    if (
      typeof username !== "string" ||
      !USERNAME.test(username) ||
      typeof password !== "string" ||
      password.length < 12 ||
      password.length > 128 ||
      typeof rememberMe !== "boolean" ||
      (setupToken !== undefined && typeof setupToken !== "string")
    ) {
      return null;
    }
    return { username, password, rememberMe, setupToken };
  } catch {
    return null;
  }
}

export function createLocalOwner({
  db,
  databasePath,
  origin,
  env,
  allowed,
  now,
}: {
  db: AppDatabase;
  databasePath: string;
  origin: string;
  env: AuthEnv;
  allowed: AllowedEmailsStore;
  now: () => number;
}) {
  if (env.devIdentity) {
    throw new Error("SPLAYFLO_DEV_IDENTITY is unavailable in standalone Muse");
  }
  const baseURL = agentOAuthOrigin(env.baseURL ?? origin);
  const files = localAuthFiles(databasePath);
  const installed = db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      role: users.role,
    })
    .from(users)
    .all();
  // Setup is only for an empty database. A second provisioned local person
  // has an independent credential and the same ordinary account checks.
  if (
    installed.some(
      (person) =>
        person.id === "dev" ||
        person.role !== "user" ||
        !USERNAME.test(person.name) ||
        person.email !== localEmail(person.name)
    )
  ) {
    throw new Error(
      "Standalone Muse requires its own database. Check DATABASE_PATH."
    );
  }
  const secret = env.secret ?? files.secret();
  if (
    secret.length < 32 ||
    secret === "better-auth-secret-12345678901234567890"
  ) {
    throw new Error(
      "Set a unique BETTER_AUTH_SECRET of at least 32 characters"
    );
  }
  const localAllowed: AllowedEmailsStore = {
    ...allowed,
    get(email) {
      const user = db
        .select({ id: users.id, name: users.name })
        .from(users)
        .innerJoin(accounts, eq(accounts.userId, users.id))
        .where(
          and(
            eq(users.email, email),
            eq(users.role, "user"),
            eq(accounts.providerId, "credential"),
            eq(accounts.accountId, users.id),
            isNotNull(accounts.password)
          )
        )
        .get();
      if (
        !user ||
        user.id === "dev" ||
        !USERNAME.test(user.name) ||
        email !== localEmail(user.name)
      ) {
        return null;
      }
      const entry = allowed.get(email);
      return entry?.kind === "person" && entry.role === "user" ? entry : null;
    },
  };
  let initialized = installed.length > 0;
  let setup: { token: Buffer; expiresAt: number } | undefined;
  let attempts: number[] = [];

  async function claim(
    { username, password, setupToken }: Credentials,
    auth: LocalAuth
  ) {
    if (initialized) {
      return error(409);
    }
    const pending = setup;
    if (
      !pending ||
      now() >= pending.expiresAt ||
      !setupToken ||
      !/^[\w-]{43}$/.test(setupToken) ||
      !timingSafeEqual(Buffer.from(setupToken), pending.token)
    ) {
      return error(403);
    }
    const hash = await auth.hash(password);
    // Hash before locking. Recheck after the await and take the write lock
    // before inspecting emptiness. No partial installation can survive a crash.
    const person = {
      id: randomUUID(),
      name: username,
      email: localEmail(username),
      role: "user",
    };
    const refusal = db.transaction(
      (tx) => {
        if (tx.select({ id: users.id }).from(users).get()) {
          return 409;
        }
        const time = now();
        if (pending !== setup || time >= pending.expiresAt) {
          return 403;
        }
        const timestamp = new Date(time);
        tx.insert(allowedEmails)
          .values({ email: person.email, addedAt: time })
          .run();
        tx.insert(users)
          .values({ ...person, createdAt: timestamp, updatedAt: timestamp })
          .run();
        tx.insert(accounts)
          .values({
            id: randomUUID(),
            accountId: person.id,
            userId: person.id,
            providerId: "credential",
            password: hash,
            createdAt: timestamp,
            updatedAt: timestamp,
          })
          .run();
        return null;
      },
      { behavior: "immediate" }
    );
    if (refusal) {
      return error(refusal);
    }
    initialized = true;
    setup = undefined;
    files.clearSetup();
    return null;
  }

  async function login(request: Request, auth: LocalAuth) {
    const body = await readCredentials(request);
    if (!body) {
      return error(400);
    }
    // One installation, one budget. Untrusted forwarding headers and username
    // variations must not create additional buckets.
    const time = now();
    attempts = attempts.filter((at) => time - at < ATTEMPT_WINDOW);
    if (attempts.length >= ATTEMPT_LIMIT) {
      const limited = error(429);
      limited.headers.set(
        "Retry-After",
        String(Math.ceil((attempts[0] + ATTEMPT_WINDOW - time) / 1000))
      );
      return limited;
    }
    attempts.push(time);
    if (body.setupToken !== undefined) {
      const refusal = await claim(body, auth);
      if (refusal) {
        return refusal;
      }
    }
    const email = localEmail(body.username);
    if (!localAllowed.get(email)) {
      // Match the work of Better Auth's missing-user path without issuing a
      // session for disabled accounts or a foreign credential in the database.
      await auth.hash(body.password);
      return error(401);
    }
    const result = await auth.signIn({
      email,
      password: body.password,
      rememberMe: body.rememberMe,
    });
    if (!(result.ok && localAllowed.get(email))) {
      return error(result.status >= 500 ? 503 : 401);
    }
    const headers = new Headers({ "cache-control": "no-store" });
    for (const cookie of result.headers.getSetCookie()) {
      headers.append("set-cookie", cookie);
    }
    return Response.json({ ok: true }, { headers });
  }

  return {
    env: {
      baseURL,
      secret,
      production: env.production,
      devIdentity: false,
    } satisfies AuthEnv,
    allowed: localAllowed,
    start() {
      if (initialized) {
        files.clearSetup();
        return;
      }
      const token = randomBytes(32).toString("base64url");
      setup = { token: Buffer.from(token), expiresAt: now() + SETUP_LIFETIME };
      files.writeSetup(`${baseURL}/flow#setup=${token}`);
    },
    async handle(request: Request, auth: LocalAuth) {
      const { pathname } = new URL(request.url);
      if (
        request.method !== "POST" ||
        (pathname !== "/api/auth/local" && pathname !== "/api/auth/sign-out")
      ) {
        return error(404);
      }
      const site = request.headers.get("sec-fetch-site");
      if (
        request.headers.get("origin") !== baseURL ||
        (site && site !== "same-origin")
      ) {
        return error(403);
      }
      try {
        return await (pathname === "/api/auth/local"
          ? login(request, auth)
          : auth.signOut(request));
      } catch {
        // Database errors can include bound values. Never log the exception.
        return error(503);
      }
    },
  };
}

export type LocalOwner = ReturnType<typeof createLocalOwner>;
