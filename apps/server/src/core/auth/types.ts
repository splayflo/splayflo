/** Better Auth's admin plugin roles; an account copies its role from its allowed_emails entry. */
export type PersonRole = "admin" | "user";

/** A real person signs in with Google; a script account only ever holds a minted session. */
export type PersonKind = "person" | "script";

/** Who sent a request, as the server sees it. */
export type Person = {
  id: string;
  email: string;
  name: string;
  role: PersonRole;
  kind: PersonKind;
  mockOnly: boolean;
  /** True only for the development identity (local `bun run dev`). */
  development: boolean;
  /** True when an administrator is acting through this person's session. */
  impersonated?: true;
};

/** One row of `allowed_emails`: who may have an account, and as what. */
export type AllowedEmail = {
  /** Lowercased. */
  email: string;
  role: PersonRole;
  kind: PersonKind;
  /** The account may run mock generations only. */
  mockOnly: boolean;
  /** Milliseconds. */
  addedAt: number;
};

/** What `checkAccess` is asked. */
export type AccessRequest =
  | { kind: "job"; ownerId: string | null }
  | { kind: "generate"; mock: boolean }
  | { kind: "admin" }
  /** Storing a file in the media store. */
  | { kind: "media"; action: "upload" }
  /** Reading a stored file: `holderIds` are the people who hold it. */
  | { kind: "media"; action: "read"; holderIds: readonly string[] }
  /** Syncing one's own documents (`/api/muse/sync*`). */
  | { kind: "sync" }
  /** Receiving a synced document's changes on the event stream: `ownerId` is the person the document is filed under. */
  | { kind: "doc"; ownerId: string };

export type IdentifyResult =
  | { kind: "person"; person: Person; setCookies: string[] }
  | { kind: "nobody"; setCookies: string[] }
  /** The session could not be checked (a database error): the gate answers 503. */
  | { kind: "unavailable" };

/** Who sent a request (`createIdentify`). */
export type Identify = (request: Request) => Promise<IdentifyResult>;
