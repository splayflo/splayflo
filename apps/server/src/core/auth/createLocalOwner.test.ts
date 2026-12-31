import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { accounts, allowedEmails, sessions, users } from "@/core/db/schema";
import { createMuseTestDatabase } from "@/core/db/testing/createMuseTestDatabase";
import { bootAccounts } from "./bootAccounts";
import { checkAccess } from "./checkAccess";
import { createAgentOAuth } from "./createAgentOAuth";
import { createIdentify } from "./createIdentify";

const origin = "http://127.0.0.1:38765";
const credentials = {
  username: "Art-1_2",
  password: "passphrase12",
  rememberMe: true,
};
let db: ReturnType<typeof createMuseTestDatabase>;
let time: number;

beforeEach(() => {
  db = createMuseTestDatabase();
  time = Date.now();
});
afterEach(() => db.cleanup());

async function boot(
  env: Record<string, string | undefined> = {},
  agentOAuth?: true
) {
  const local = await bootAccounts({
    db: db.db,
    env,
    agentOAuth,
    now: () => time,
    standalone: { origin, databasePath: db.path },
  });
  local.auth.localOwner?.start();
  const baseURL = local.env.baseURL;
  const setupFile = `${db.path}.setup.txt`;
  const token = () =>
    new URL(readFileSync(setupFile, "utf8")).hash.slice("#setup=".length);
  function post(body: unknown, headers: Record<string, string> = {}) {
    return local.auth.handler(
      new Request(`${baseURL}/api/auth/local`, {
        method: "POST",
        body: typeof body === "string" ? body : JSON.stringify(body),
        headers: {
          "content-type": "application/json",
          origin: baseURL ?? "",
          ...headers,
        },
      })
    );
  }
  const identify = createIdentify({
    ...local,
    devIdentity: false,
    now: () => time,
  });
  async function person(response: Response) {
    const cookie = response.headers
      .getSetCookie()
      .map((value) => value.split(";")[0])
      .join("; ");
    return identify(new Request(`${baseURL}/api/me`, { headers: { cookie } }));
  }
  return { ...local, setupFile, post, token, person };
}

test("untrusted requests, unknown fields and malformed credentials cannot claim setup", async () => {
  const t = await boot();
  const setup = { ...credentials, setupToken: t.token() };
  const rejected: Record<string, string>[] = [
    { origin: "null" },
    { origin: "" },
    { origin: "http://127.0.0.1:3000" },
    { "sec-fetch-site": "same-site" },
  ];
  for (const headers of rejected) {
    expect((await t.post(setup, headers)).status).toBe(403);
  }
  for (const body of [
    "{",
    "x".repeat(4097),
    null,
    { role: "admin" },
    { username: "az" },
    { username: "-start" },
    { username: "A".repeat(33) },
    { username: "béa" },
    { password: "x".repeat(11) },
    { password: "x".repeat(129) },
    { rememberMe: "yes" },
    { setupToken: false },
  ]) {
    expect(
      (
        await t.post(
          body && typeof body === "object" ? { ...setup, ...body } : body
        )
      ).status
    ).toBe(400);
  }
  expect((await t.post(setup, { "content-type": "text/plain" })).status).toBe(
    400
  );
  expect((await t.post({ ...setup, setupToken: "x".repeat(43) })).status).toBe(
    403
  );
  expect((await t.post(credentials)).status).toBe(401);
  expect(db.db.select().from(users).all()).toEqual([]);
  expect(t.token()).toBe(setup.setupToken);
});

test("an expired or stale link is denied, and login throttling recovers after a minute", async () => {
  const t = await boot();
  const old = t.token();
  time += 30 * 60_000;
  expect((await t.post({ ...credentials, setupToken: old })).status).toBe(403);
  const restarted = await boot();
  expect(restarted.token()).not.toBe(old);
  for (let i = 0; i < 10; i++) {
    expect(
      (
        await restarted.post(
          { ...credentials, username: `test${i}`, setupToken: old },
          { "x-real-ip": `192.0.2.${i}` }
        )
      ).status
    ).toBe(403);
  }
  const setup = { ...credentials, setupToken: restarted.token() };
  const limited = await restarted.post(setup);
  expect(limited.status).toBe(429);
  expect(limited.headers.get("retry-after")).toBe("60");
  time += 60_000;
  expect((await restarted.post(setup)).status).toBe(200);
});

test("failed account insertion rolls back all setup records and simultaneous claims admit one person", async () => {
  const t = await boot();
  const setup = { ...credentials, setupToken: t.token() };
  db.sqlite.run(
    "CREATE TRIGGER interruptSetup BEFORE INSERT ON accounts BEGIN SELECT RAISE(ABORT, 'interrupted'); END"
  );
  expect((await t.post(setup)).status).toBe(503);
  expect(db.db.select().from(users).all()).toEqual([]);
  expect(db.db.select().from(allowedEmails).all()).toEqual([]);
  expect(t.token()).toBe(setup.setupToken);
  db.sqlite.run("DROP TRIGGER interruptSetup");
  const attempts = await Promise.all([
    t.post(setup),
    t.post({ ...setup, username: "Second" }),
  ]);
  expect(attempts.map((r) => r.status).sort()).toEqual([200, 409]);
  expect(
    attempts.find((r) => r.status === 409)?.headers.has("set-cookie")
  ).toBe(false);
  expect(db.db.select().from(users).all()).toHaveLength(1);
  const records = db.db.select().from(accounts).all();
  expect(records).toHaveLength(1);
  expect(records[0].password).not.toContain(credentials.password);
  expect(existsSync(t.setupFile)).toBe(false);
  expect((await t.post(setup)).status).toBe(409);
  expect(db.db.select().from(sessions).all()).toHaveLength(1);
});

test("two provisioned local people have separate access and an active allowlist is required", async () => {
  const t = await boot();
  const first = await t.post({ ...credentials, setupToken: t.token() });
  const owner = await t.person(first);
  if (owner.kind !== "person") {
    throw new Error("Missing first local owner");
  }
  const email = "bee@muse.invalid";
  const second = {
    username: "Bee",
    password: "a second password",
    rememberMe: false,
  };
  const id = crypto.randomUUID();
  const createdAt = new Date();
  const hash = await (await t.auth.$context).password.hash(second.password);
  db.db
    .insert(users)
    .values({
      id,
      email,
      name: "Bee",
      role: "user",
      createdAt,
      updatedAt: createdAt,
    })
    .run();
  db.db
    .insert(accounts)
    .values({
      id: crypto.randomUUID(),
      accountId: id,
      userId: id,
      providerId: "credential",
      password: hash,
      createdAt,
      updatedAt: createdAt,
    })
    .run();
  t.allowed.put({
    email,
    role: "user",
    kind: "person",
    mockOnly: false,
    addedAt: time,
  });
  const restarted = await boot();
  expect(existsSync(t.setupFile)).toBe(false);
  expect(
    (await restarted.post({ ...credentials, username: "bee" })).status
  ).toBe(401);
  const login = await restarted.post(second);
  const identified = await restarted.person(login);
  if (identified.kind !== "person") {
    throw new Error("Missing second local person");
  }
  expect(identified.person.id).toBe(id);
  expect(checkAccess(identified.person, { kind: "doc", ownerId: id })).toBe(
    true
  );
  expect(
    checkAccess(identified.person, { kind: "doc", ownerId: owner.person.id })
  ).toBe(false);
  expect(checkAccess(identified.person, { kind: "admin" })).toBe(false);
  expect(await restarted.person(first)).toMatchObject({
    kind: "person",
    person: { id: owner.person.id },
  });
  db.sqlite
    .prepare("UPDATE sessions SET impersonated_by = ? WHERE user_id = ?")
    .run("admin", id);
  expect((await restarted.person(login)).kind).toBe("nobody");
  db.sqlite
    .prepare("UPDATE sessions SET impersonated_by = NULL WHERE user_id = ?")
    .run(id);
  t.allowed.remove(email);
  expect((await restarted.person(login)).kind).toBe("nobody");
  expect((await restarted.post(second)).status).toBe(401);
  expect(db.db.select().from(sessions).all()).toHaveLength(2);
});

function unscopedCookies(cookies: string[]) {
  return cookies
    .filter(
      (line) =>
        !(
          line.split("; ").slice(1).includes("Path=/api") &&
          /^muse-local-[a-f0-9]{24}\./.test(line)
        )
    )
    .map((line) => line.split("=")[0]);
}

test("owner cookies stay under /api for remembered, temporary, renewed and cleared sessions", async () => {
  const local = await boot();
  const login = await local.post({ ...credentials, setupToken: local.token() });
  const remembered = login.headers.getSetCookie();
  expect(remembered).toHaveLength(1);
  expect(unscopedCookies(remembered)).toEqual([]);
  expect(remembered[0]).toContain("Max-Age=");
  // Renaming cookies per installation prevents one installation from
  // overwriting another's session when both use the same loopback host.
  const otherDb = createMuseTestDatabase();
  try {
    const second = await bootAccounts({
      db: otherDb.db,
      env: {},
      now: Date.now,
      standalone: {
        databasePath: otherDb.path,
        origin: "http://127.0.0.1:38766",
      },
    });
    const firstName = remembered[0].split("=")[0];
    const secondName = (await second.auth.$context).authCookies.sessionToken
      .name;
    expect(secondName).not.toBe(firstName);
    expect(firstName).not.toContain(
      readFileSync(`${db.path}.auth-secret`, "utf8").slice(0, 8)
    );
  } finally {
    otherDb.cleanup();
  }
  db.sqlite
    .prepare("UPDATE sessions SET expires_at = ?")
    .run(Date.now() + 5 * 86_400_000);
  const renewed = await local.person(login);
  if (renewed.kind !== "person") {
    throw new Error("Missing renewed session");
  }
  expect(renewed.setCookies).toHaveLength(1);
  expect(unscopedCookies(renewed.setCookies)).toEqual([]);
  const temporary = await local.post({ ...credentials, rememberMe: false });
  const cookies = temporary.headers.getSetCookie();
  expect(cookies).toHaveLength(2);
  expect(unscopedCookies(cookies)).toEqual([]);
  for (const line of cookies) {
    expect(line).not.toContain("Max-Age=");
  }
  const cookie = cookies.map((line) => line.split(";")[0]).join("; ");
  const signOut = await local.auth.handler(
    new Request(`${origin}/api/auth/sign-out`, {
      method: "POST",
      headers: { cookie, origin, "content-type": "application/json" },
      body: "{}",
    })
  );
  expect(signOut.status).toBe(200);
  const cleared = signOut.headers.getSetCookie();
  expect(unscopedCookies(cleared)).toEqual([]);
  for (const name of ["session_token", "dont_remember"]) {
    expect(cleared.find((line) => line.includes(`.${name}=;`))).toContain(
      "Max-Age=0"
    );
  }
  expect((await local.person(temporary)).kind).toBe("nobody");
});

test("configured HTTPS uses host-only secure cookies and ignores hosted provider settings", async () => {
  const t = await boot({
    NODE_ENV: "production",
    MUSE_WORLD: "test",
    BETTER_AUTH_URL: "https://editor.example.test/",
    BETTER_AUTH_SECRET: "test-only-secret-for-local-https-muse",
    GOOGLE_CLIENT_ID: "private",
    GOOGLE_CLIENT_SECRET: "private",
    AUTH_COOKIE_DOMAIN: "example.test",
  });
  expect((await t.auth.$context).socialProviders).toEqual([]);
  expect(existsSync(`${db.path}.auth-secret`)).toBe(false);
  expect(readFileSync(t.setupFile, "utf8")).toStartWith(
    "https://editor.example.test/flow#setup="
  );
  const result = await t.post({
    username: "1".repeat(32),
    password: "x".repeat(128),
    rememberMe: true,
    setupToken: t.token(),
  });
  expect(result.status).toBe(200);
  const cookie = result.headers.get("set-cookie");
  expect(cookie).toStartWith("__Secure-muse-local.session_token=");
  expect(cookie?.split("; ")).toContain("Path=/api");
  expect(cookie).toContain("; Secure");
  expect(cookie).not.toContain("Domain=");
});

test("foreign database and weak or unsafe configurations fail before writing setup files", async () => {
  for (const env of [
    { BETTER_AUTH_SECRET: "short" },
    { BETTER_AUTH_URL: "http://editor.example.test" },
    { SPLAYFLO_DEV_IDENTITY: "1" },
  ]) {
    await expect(boot(env)).rejects.toThrow();
  }
  db.db
    .insert(users)
    .values({
      id: "dev",
      name: "Development",
      email: "dev@muse.invalid",
      role: "user",
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    .run();
  await expect(boot()).rejects.toThrow("DATABASE_PATH");
  expect(existsSync(`${db.path}.setup.txt`)).toBe(false);
});

test("agent sign-in returns only validated parameters and still requires consent for the signed-in person", async () => {
  const local = await boot({}, true);
  const oauth = createAgentOAuth({
    ...local,
    db: db.db,
    storeId: "test-store",
    now: Date.now,
  });
  if (!oauth) {
    throw new Error("Missing agent OAuth");
  }
  const authorize = `${origin}/api/muse/agent/authorize`;
  const params = new URLSearchParams({
    response_type: "code",
    client_id: "muse-codex",
    redirect_uri: "http://127.0.0.1:53129/callback",
    code_challenge_method: "S256",
    code_challenge: "a".repeat(43),
    state: "return & check",
    resource: `${origin}/api/muse/agent/mcp`,
    scope: "mcp",
    returnUrl: "https://another.example.test",
  });
  const redirect = async (url: string, cookie = "") => {
    const response = await oauth.handle(
      new Request(url, { headers: { cookie } })
    );
    expect(response.status).toBe(303);
    return new URL(response.headers.get("location") ?? "");
  };
  const signed = await redirect(`${authorize}?${params}`);
  const altered = new URL(signed);
  altered.searchParams.set("state", "changed");
  expect((await oauth.handle(new Request(altered.href))).status).toBe(400);
  const login = await redirect(signed.href);
  expect(login.origin).toBe(origin);
  expect(login.pathname).toBe("/flow");
  expect(login.search).toBe("");
  expect(login.hash).toStartWith("#authorize=");
  const query = new URLSearchParams(login.hash.slice(1)).get("authorize");
  if (!query) {
    throw new Error("Missing agent login continuation");
  }
  params.delete("returnUrl");
  params.set("prompt", "consent");
  expect(Object.fromEntries(new URLSearchParams(query))).toEqual(
    Object.fromEntries(params)
  );
  const result = await local.post({
    ...credentials,
    setupToken: local.token(),
  });
  const cookie = result.headers.get("set-cookie")?.split(";")[0] ?? "";
  const consent = await redirect(`${authorize}?${query}`, cookie);
  expect(consent.pathname).toBe("/api/muse/agent/consent");
  db.sqlite
    .prepare("UPDATE sessions SET expires_at = ?")
    .run(Date.now() + 5 * 86_400_000);
  const view = await oauth.handle(
    new Request(consent.href, { headers: { cookie } })
  );
  const page = await view.text();
  expect(view.status).toBe(200);
  expect(view.headers.getSetCookie()).toHaveLength(1);
  expect(unscopedCookies(view.headers.getSetCookie())).toEqual([]);
  expect(page).toContain(credentials.username);
  expect(page).not.toContain("@muse.invalid");
  expect(page).not.toContain("Sign in with Google");
  expect(page).toContain('value="connect"');
  expect(page).toContain('name="label"');
  expect(page).toContain("No canvas access yet");
  expect(page).toContain('value="connect-library"');
  expect(page).toContain('value="cancel"');
  expect((await oauth.handle(new Request(consent.href))).status).toBe(403);
  const canceled = await oauth.handle(
    new Request(origin + consent.pathname, {
      method: "POST",
      headers: { origin, cookie },
      body: new URLSearchParams({
        action: "cancel",
        oauth_query: consent.search.slice(1),
      }),
    })
  );
  expect(canceled.status).toBe(303);
  expect(unscopedCookies(canceled.headers.getSetCookie())).toEqual([]);
  const callback = new URL(canceled.headers.get("location") ?? "");
  expect(callback.origin).toBe("http://127.0.0.1:53129");
  expect(callback.pathname).toBe("/callback");
  expect(callback.searchParams.get("error")).toBe("access_denied");
  expect(
    db.sqlite.query("SELECT id FROM muse_agent_connections").all()
  ).toEqual([]);
});
