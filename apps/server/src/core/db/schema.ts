import {
  type DeletedBy,
  DOC_KINDS,
  type NodeIncarnation,
  SYNC_DEVICE_LABELS,
  type VersionReason,
  type VersionSide,
} from "@splayflo/sync";
import {
  type GenerationBatchProgress,
  type GenerationDelivery,
  type GenerationExecution,
  type GenerationKind,
  type GenerationOutput,
  type JobModality,
  PAGE_CONVENTIONS,
  STORED_MEDIA_TYPES,
} from "@splayflo/wire";
import { relations, sql } from "drizzle-orm";
import {
  blob,
  foreignKey,
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  unique,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import type { PersonKind, PersonRole } from "@/core/auth/types";
import type { UsageApp, UsageKind, UsageStatus } from "@/core/usage/types";
import type {
  GenerationActionInput,
  GenerationAdmission,
  GenerationAssetRole,
  GenerationDeliveryReceipt,
  GenerationFinalization,
  GenerationRecord,
  GenerationRefusalReceipt,
  GenerationResult,
  SunoRunAudio,
} from "@/domains/muse/generation/types";

export const completions = sqliteTable("completions", {
  // Primary key
  id: integer("id").primaryKey({ autoIncrement: true }),

  // Timestamps
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),

  // Model info
  provider: text("provider").notNull(), // 'gateway', 'openrouter', 'fal', 'mock' adapter ids
  model: text("model").notNull(), // 'anthropic/claude-sonnet-4', etc.

  // Request
  prompt: text("prompt").notNull(),
  systemPrompt: text("system_prompt"),

  // Response
  response: text("response").notNull(),
  status: text("status").notNull().default("ok"), // 'ok' | 'error'
  error: text("error"),

  // Metadata
  tokensPrompt: integer("tokens_prompt"),
  tokensCompletion: integer("tokens_completion"),
  tokensTotal: integer("tokens_total"),
  cost: real("cost"),
  latencyMs: integer("latency_ms"),

  // Optional categorization
  tags: text("tags"), // JSON array: '["coding", "analysis"]'
  notes: text("notes"),
  rating: integer("rating"), // 1-5
});

export type Completion = typeof completions.$inferSelect;
export type NewCompletion = typeof completions.$inferInsert;

export const VIDEO_JOB_STATUSES = [
  "queued",
  "running",
  "ready",
  "failed",
  "cancelled",
  "submission_unknown",
  "result_unknown",
] as const;

export const ARTIFACT_STATUSES = [
  "pending",
  "materializing",
  "ready",
  "missing",
  "blocked",
] as const;

export const INTENT_STATES = ["claimed", "cancelled", "inconsistent"] as const;

export const PROVIDER_IDS = [
  "gateway",
  "openrouter",
  "fal",
  "anthropic",
  "kie",
  "mock",
] as const;

const JOB_MODALITIES = [
  "image",
  "video",
  "audio",
  "model",
] as const satisfies readonly JobModality[];

export const videoJobs = sqliteTable("video_jobs", {
  id: text("id").primaryKey(),
  provider: text("provider", { enum: PROVIDER_IDS }).notNull(),
  upstreamJobId: text("upstreamJobId"),
  model: text("model"),
  status: text("status", { enum: VIDEO_JOB_STATUSES }).notNull(),
  artifactStatus: text("artifactStatus", { enum: ARTIFACT_STATUSES })
    .notNull()
    .default("pending"),
  error: text("error"),
  artifactPath: text("artifactPath"),
  byteLength: integer("byteLength"),
  mediaType: text("mediaType"),
  capacityHeldUntil: integer("capacityHeldUntil"),
  bootToken: text("bootToken").notNull(),
  materializerToken: text("materializerToken"),
  tempPath: text("tempPath"),
  candidateMediaType: text("candidateMediaType"),
  materializationAttempts: integer("materializationAttempts")
    .notNull()
    .default(0),
  nextMaterializationAt: integer("nextMaterializationAt"),
  createdAt: integer("createdAt").notNull(),
  updatedAt: integer("updatedAt").notNull(),
  expiresAt: integer("expiresAt"),
  /** Rows written before images joined the store are video. */
  modality: text("modality", { enum: JOB_MODALITIES })
    .notNull()
    .default("video"),
  /** JSON array of `{ feature, details? }`, written with a synchronous image result. */
  warnings: text("warnings"),
  acceptedProvenance: text("acceptedProvenance"),
  dispatchContract: text("dispatchContract"),
  /** Empty until accounts exist. */
  ownerId: text("ownerId"),
  /** The app that submitted the job, from the request's `Origin`. */
  app: text("app"),
  /** When the call to the host started (the `queued → running` step). */
  dispatchedAt: integer("dispatchedAt"),
  /** USD the host reported for this job; null means unknown. */
  costUsd: real("costUsd"),
  /** The host's own id for the call, when it gives one. */
  hostRequestId: text("hostRequestId"),
});

export const jobIntents = sqliteTable("job_intents", {
  jobId: text("jobId").primaryKey(),
  state: text("state", { enum: INTENT_STATES }).notNull(),
  createdAt: integer("createdAt").notNull(),
});

export const videoStoreOwner = sqliteTable("video_store_owner", {
  singleton: integer("singleton").primaryKey(),
  token: text("token").notNull(),
  pid: integer("pid").notNull(),
  createdAt: integer("createdAt").notNull(),
});

// Better Auth's tables, as its CLI generates them (`auth generate`; Drizzle,
// SQLite, usePlural, admin plugin). Better Auth checks them against its own
// model at startup and on every request, so change them only by generating
// again with the pinned version.
export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" })
    .default(false)
    .notNull(),
  image: text("image"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .$onUpdate(() => new Date())
    .notNull(),
  role: text("role"),
  banned: integer("banned", { mode: "boolean" }).default(false),
  banReason: text("ban_reason"),
  banExpires: integer("ban_expires", { mode: "timestamp_ms" }),
});

export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .$onUpdate(() => new Date())
      .notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    impersonatedBy: text("impersonated_by"),
  },
  (table) => [index("sessions_userId_idx").on(table.userId)]
);

export const accounts = sqliteTable(
  "accounts",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: integer("access_token_expires_at", {
      mode: "timestamp_ms",
    }),
    refreshTokenExpiresAt: integer("refresh_token_expires_at", {
      mode: "timestamp_ms",
    }),
    scope: text("scope"),
    password: text("password"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("accounts_userId_idx").on(table.userId)]
);

export const verifications = sqliteTable(
  "verifications",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("verifications_identifier_idx").on(table.identifier)]
);

// Models from @better-auth/oauth-provider 1.7.7, using the same plural
// model mapping as the human auth adapter.
export const oauthClients = sqliteTable(
  "oauth_clients",
  {
    id: text("id").primaryKey(),
    clientId: text("client_id").notNull().unique(),
    clientSecret: text("client_secret"),
    clientDiscoveryId: text("client_discovery_id"),
    disabled: integer("disabled", { mode: "boolean" }).default(false),
    skipConsent: integer("skip_consent", { mode: "boolean" }),
    enableEndSession: integer("enable_end_session", { mode: "boolean" }),
    subjectType: text("subject_type"),
    scopes: text("scopes"),
    clientCredentialsScopes: text("client_credentials_scopes").default("[]"),
    userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }),
    name: text("name"),
    uri: text("uri"),
    icon: text("icon"),
    contacts: text("contacts"),
    tos: text("tos"),
    policy: text("policy"),
    softwareId: text("software_id"),
    softwareVersion: text("software_version"),
    softwareStatement: text("software_statement"),
    redirectUris: text("redirect_uris").notNull(),
    postLogoutRedirectUris: text("post_logout_redirect_uris"),
    backchannelLogoutUri: text("backchannel_logout_uri"),
    backchannelLogoutSessionRequired: integer(
      "backchannel_logout_session_required",
      { mode: "boolean" }
    ),
    tokenEndpointAuthMethod: text("token_endpoint_auth_method"),
    applicationType: text("application_type"),
    jwks: text("jwks"),
    jwksUri: text("jwks_uri"),
    grantTypes: text("grant_types"),
    responseTypes: text("response_types"),
    requirePKCE: integer("require_pkce", { mode: "boolean" }),
    dpopBoundAccessTokens: integer("dpop_bound_access_tokens", {
      mode: "boolean",
    }).default(false),
    referenceId: text("reference_id"),
    metadata: text("metadata"),
  },
  (table) => [index("oauthClient_userId_idx").on(table.userId)]
);

export const oauthResources = sqliteTable("oauth_resources", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull().unique(),
  name: text("name").notNull(),
  accessTokenTtl: integer("access_token_ttl"),
  refreshTokenTtl: integer("refresh_token_ttl"),
  signingAlgorithm: text("signing_algorithm"),
  signingKeyId: text("signing_key_id"),
  allowedScopes: text("allowed_scopes"),
  customClaims: text("custom_claims"),
  dpopBoundAccessTokensRequired: integer("dpop_bound_access_tokens_required", {
    mode: "boolean",
  }).default(false),
  disabled: integer("disabled", { mode: "boolean" }).default(false),
  createdAt: integer("created_at", { mode: "timestamp_ms" }),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }),
  policyVersion: integer("policy_version").default(1),
  metadata: text("metadata"),
});

export const oauthClientResources = sqliteTable(
  "oauth_client_resources",
  {
    id: text("id").primaryKey(),
    clientId: text("client_id")
      .notNull()
      .references(() => oauthClients.clientId, { onDelete: "cascade" }),
    resourceId: text("resource_id")
      .notNull()
      .references(() => oauthResources.identifier, { onDelete: "cascade" }),
    metadata: text("metadata"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }),
  },
  (table) => [
    index("oauthClientResource_clientId_idx").on(table.clientId),
    index("oauthClientResource_resourceId_idx").on(table.resourceId),
    uniqueIndex("oauthClientResource_clientId_resourceId_idx").on(
      table.clientId,
      table.resourceId
    ),
  ]
);

export const oauthRefreshTokens = sqliteTable(
  "oauth_refresh_tokens",
  {
    id: text("id").primaryKey(),
    token: text("token").notNull().unique(),
    clientId: text("client_id")
      .notNull()
      .references(() => oauthClients.clientId, { onDelete: "cascade" }),
    sessionId: text("session_id").references(() => sessions.id, {
      onDelete: "set null",
    }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    referenceId: text("reference_id"),
    authorizationCodeId: text("authorization_code_id"),
    resources: text("resources"),
    requestedUserInfoClaims: text("requested_user_info_claims"),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    revoked: integer("revoked", { mode: "timestamp_ms" }),
    rotatedAt: integer("rotated_at", { mode: "timestamp_ms" }),
    rotationReplayResponse: text("rotation_replay_response"),
    rotationReplayExpiresAt: integer("rotation_replay_expires_at", {
      mode: "timestamp_ms",
    }),
    authTime: integer("auth_time", { mode: "timestamp_ms" }),
    confirmation: text("confirmation"),
    scopes: text("scopes").notNull(),
  },
  (table) => [
    index("oauthRefreshToken_clientId_idx").on(table.clientId),
    index("oauthRefreshToken_sessionId_idx").on(table.sessionId),
    index("oauthRefreshToken_userId_idx").on(table.userId),
    index("oauthRefreshToken_authorizationCodeId_idx").on(
      table.authorizationCodeId
    ),
  ]
);

export const oauthAccessTokens = sqliteTable(
  "oauth_access_tokens",
  {
    id: text("id").primaryKey(),
    token: text("token").notNull().unique(),
    clientId: text("client_id")
      .notNull()
      .references(() => oauthClients.clientId, { onDelete: "cascade" }),
    sessionId: text("session_id").references(() => sessions.id, {
      onDelete: "set null",
    }),
    userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
    referenceId: text("reference_id"),
    authorizationCodeId: text("authorization_code_id"),
    resources: text("resources"),
    requestedUserInfoClaims: text("requested_user_info_claims"),
    refreshId: text("refresh_id").references(() => oauthRefreshTokens.id, {
      onDelete: "cascade",
    }),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    revoked: integer("revoked", { mode: "timestamp_ms" }),
    confirmation: text("confirmation"),
    scopes: text("scopes").notNull(),
  },
  (table) => [
    index("oauthAccessToken_clientId_idx").on(table.clientId),
    index("oauthAccessToken_sessionId_idx").on(table.sessionId),
    index("oauthAccessToken_userId_idx").on(table.userId),
    index("oauthAccessToken_authorizationCodeId_idx").on(
      table.authorizationCodeId
    ),
    index("oauthAccessToken_refreshId_idx").on(table.refreshId),
  ]
);

export const oauthConsents = sqliteTable(
  "oauth_consents",
  {
    id: text("id").primaryKey(),
    clientId: text("client_id")
      .notNull()
      .references(() => oauthClients.clientId, { onDelete: "cascade" }),
    userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
    referenceId: text("reference_id"),
    resources: text("resources"),
    requestedUserInfoClaims: text("requested_user_info_claims"),
    scopes: text("scopes").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    index("oauthConsent_clientId_idx").on(table.clientId),
    index("oauthConsent_userId_idx").on(table.userId),
    uniqueIndex("oauthConsent_referenceId_idx").on(table.referenceId),
  ]
);

export const oauthClientAssertions = sqliteTable("oauth_client_assertions", {
  id: text("id").primaryKey(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
});

/** One-use browser consent decisions, limited to a single owner and store. */
export const museAgentOAuthDecisions = sqliteTable(
  "muse_agent_oauth_decisions",
  {
    id: text("id").primaryKey(),
    personId: text("person_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    storeId: text("store_id").notNull(),
    accepted: integer("accepted", { mode: "boolean" }).notNull(),
    label: text("label"),
    replaceReference: text("replaceReference"),
    canvasOperations: integer("canvasOperations", { mode: "boolean" })
      .notNull()
      .default(false),
    execution: integer("execution", { mode: "boolean" })
      .notNull()
      .default(false),
    libraryAccess: integer("libraryAccess", { mode: "boolean" })
      .notNull()
      .default(false),
    expiresAt: integer("expires_at").notNull(),
  }
);

export const usersRelations = relations(users, ({ many }) => ({
  sessions: many(sessions),
  accounts: many(accounts),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, {
    fields: [sessions.userId],
    references: [users.id],
  }),
}));

export const accountsRelations = relations(accounts, ({ one }) => ({
  user: one(users, {
    fields: [accounts.userId],
    references: [users.id],
  }),
}));

const PERSON_ROLES = ["admin", "user"] as const satisfies readonly PersonRole[];

const PERSON_KINDS = [
  "person",
  "script",
] as const satisfies readonly PersonKind[];

/** Who may have an account. The sign-up rule reads it; the people command writes it. */
export const allowedEmails = sqliteTable("allowed_emails", {
  /** Lowercased. */
  email: text("email").primaryKey(),
  /** Copied to the account at sign-up. */
  role: text("role", { enum: PERSON_ROLES }).notNull().default("user"),
  kind: text("kind", { enum: PERSON_KINDS }).notNull().default("person"),
  /** The account may run mock generations only. */
  mockOnly: integer("mockOnly", { mode: "boolean" }).notNull().default(false),
  /** Milliseconds. */
  addedAt: integer("addedAt").notNull(),
});

const USAGE_APPS = [
  "muse",
  "script",
  "other",
] as const satisfies readonly UsageApp[];

const USAGE_KINDS = [
  "text",
  "stream",
  "name",
  "image",
  "video",
  "audio",
  "model",
] as const satisfies readonly UsageKind[];

const USAGE_STATUSES = [
  "running",
  "ok",
  "failed",
  "cancelled",
  "unknown",
] as const satisfies readonly UsageStatus[];

/** One row per generation, against the person who ran it. */
export const usageRecords = sqliteTable("usage_records", {
  /** UUID. */
  id: text("id").primaryKey(),
  /** Milliseconds. */
  createdAt: integer("createdAt").notNull(),
  personId: text("personId")
    .notNull()
    .references(() => users.id),
  app: text("app", { enum: USAGE_APPS }).notNull(),
  kind: text("kind", { enum: USAGE_KINDS }).notNull(),
  /** As the request or the job row names it. */
  model: text("model").notNull(),
  host: text("host", { enum: PROVIDER_IDS }).notNull(),
  mock: integer("mock", { mode: "boolean" }).notNull(),
  status: text("status", { enum: USAGE_STATUSES }).notNull(),
  inputTokens: integer("inputTokens"),
  outputTokens: integer("outputTokens"),
  totalTokens: integer("totalTokens"),
  /** USD; null means unknown, never 0 by assumption. */
  costUsd: real("costUsd"),
  /** The host's own id for the call. */
  hostRequestId: text("hostRequestId"),
  /** Image and video runs: one record per job. */
  jobId: text("jobId").unique(),
  durationMs: integer("durationMs"),
});

/** How a person came to hold a stored file. */
export const MEDIA_HOLDER_SOURCES = ["upload", "generation"] as const;

/**
 * One row per file in the media store (`MUSE_MEDIA_DIR/store`). A file counts
 * only while it exists on disk with exactly `byteLength` bytes.
 */
export const mediaFiles = sqliteTable("media_files", {
  /** The file's SHA-256, 64 lowercase hex: the browser's asset id. */
  hash: text("hash").primaryKey(),
  byteLength: integer("byteLength").notNull(),
  /** Typed by the file's own bytes (`sniffMediaMime`). */
  mediaType: text("mediaType", { enum: STORED_MEDIA_TYPES }).notNull(),
  /** Milliseconds. */
  createdAt: integer("createdAt").notNull(),
});

/**
 * Who may read a stored file: the people who uploaded it or whose run made
 * it. The references are declared, not enforced: foreign keys are off on the
 * server's connection, as for `usage_records`.
 */
export const mediaHolders = sqliteTable(
  "media_holders",
  {
    personId: text("personId")
      .notNull()
      .references(() => users.id),
    hash: text("hash")
      .notNull()
      .references(() => mediaFiles.hash),
    source: text("source", { enum: MEDIA_HOLDER_SOURCES }).notNull(),
    /** Milliseconds. */
    createdAt: integer("createdAt").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.personId, table.hash] }),
    // Every read asks by hash, which the primary key does not lead with.
    index("media_holders_hash_idx").on(table.hash),
  ]
);

/**
 * The sync store's id (phase 3.4): one row, minted the first time the server
 * boots on this database. `sync rotate-store` replaces it after a restore, so
 * every device treats the restored server as a reset and pushes what it holds.
 */
export const syncStore = sqliteTable("sync_store", {
  storeId: text("storeId").primaryKey(),
  /** Milliseconds. */
  createdAt: integer("createdAt").notNull(),
  minimumMuseMutationProtocol: integer("minimumMuseMutationProtocol")
    .notNull()
    .default(0),
});

/** Each syncing person's highest stored update number. */
export const syncPeople = sqliteTable("sync_people", {
  personId: text("personId").primaryKey(),
  headSeq: integer("headSeq").notNull(),
});

/**
 * One row per synced document of a person (`@splayflo/sync`'s document ids).
 * `state` is the folded state, null until the first fold; the rows after it
 * are in `sync_updates`. A deleted document keeps its row for good.
 */
export const syncDocs = sqliteTable(
  "sync_docs",
  {
    personId: text("personId").notNull(),
    docId: text("docId").notNull(),
    kind: text("kind", { enum: DOC_KINDS }).notNull(),
    state: blob("state", { mode: "buffer" }),
    /** The rows in `sync_updates` after the state. */
    rowCount: integer("rowCount").notNull(),
    /** The seq of the document's latest change: its latest row, its deletion. */
    lastSeq: integer("lastSeq").notNull(),
    /** Milliseconds, as are the three below. */
    createdAt: integer("createdAt").notNull(),
    updatedAt: integer("updatedAt").notNull(),
    /** Set once the document is marked deleted, never cleared. */
    deletedAt: integer("deletedAt"),
    /** Set once a deleted document's content is purged (step 4). */
    purgedAt: integer("purgedAt"),
    /** Set while a history is removed as an orphan (step 4); the next append clears it. */
    removedAt: integer("removedAt"),
    /** A canvas row's list name when the server marked it deleted; a purge keeps it. */
    deletedName: text("deletedName"),
  },
  (table) => [
    primaryKey({ columns: [table.personId, table.docId] }),
    // The catch-up lists a person's documents by lastSeq.
    index("sync_docs_last_seq_idx").on(table.personId, table.lastSeq),
  ]
);

/** Every stored update not yet folded, numbered per person. */
export const syncUpdates = sqliteTable(
  "sync_updates",
  {
    personId: text("personId").notNull(),
    seq: integer("seq").notNull(),
    docId: text("docId").notNull(),
    update: blob("update", { mode: "buffer" }).notNull(),
    /** Milliseconds. */
    createdAt: integer("createdAt").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.personId, table.seq] }),
    // A document's updates in order, as `load` reads them.
    index("sync_updates_doc_idx").on(table.personId, table.docId, table.seq),
  ]
);

/**
 * What the sync cleanup (step 4) found unused, per person, and since when: a
 * file (`media:<hash>`) or a document (`doc:<docId>`). A pass that finds the
 * subject used again deletes its row; one that finds it unused for 7 days
 * acts on it and deletes the row.
 */
export const syncCleanup = sqliteTable(
  "sync_cleanup",
  {
    personId: text("personId").notNull(),
    subject: text("subject").notNull(),
    /** Milliseconds: the first pass that found it unused. */
    unusedSince: integer("unusedSince").notNull(),
  },
  (table) => [primaryKey({ columns: [table.personId, table.subject] })]
);

const VERSION_REASONS = [
  "reconnect",
  "deletion",
  "restore",
] as const satisfies readonly VersionReason[];
const DELETED_BY = [
  "device",
  "elsewhere",
] as const satisfies readonly DeletedBy[];
const VERSION_SIDES = [
  "before",
  "copy",
] as const satisfies readonly VersionSide[];

/**
 * A saved version of one canvas (versions spec §3): what a reconnect, a
 * deletion or a restore kept. Its document rows are in `sync_version_docs`;
 * `bytes` is the sum of their `before` and `copy` lengths.
 */
export const syncVersions = sqliteTable(
  "sync_versions",
  {
    personId: text("personId").notNull(),
    /** A UUID. */
    versionId: text("versionId").notNull(),
    canvasId: text("canvasId").notNull(),
    reason: text("reason", { enum: VERSION_REASONS }).notNull(),
    deletedBy: text("deletedBy", { enum: DELETED_BY }),
    /** Null for a `restore` version. */
    reconnectId: text("reconnectId"),
    device: text("device", { enum: SYNC_DEVICE_LABELS }).notNull(),
    canvasName: text("canvasName"),
    restoredAs: text("restoredAs"),
    /** The name a restore as new gave the canvas `restoredAs` names. */
    restoredName: text("restoredName"),
    /** A `restore` version's side, and the reason and device of the version it came from. */
    restoredSide: text("restoredSide", { enum: VERSION_SIDES }),
    restoredFromReason: text("restoredFromReason", { enum: VERSION_REASONS }),
    restoredFromDevice: text("restoredFromDevice", {
      enum: SYNC_DEVICE_LABELS,
    }),
    bytes: integer("bytes").notNull(),
    /** Milliseconds. */
    createdAt: integer("createdAt").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.personId, table.versionId] }),
    // A canvas's versions, as the panel and the per-canvas trim read them.
    index("sync_versions_canvas_idx").on(
      table.personId,
      table.canvasId,
      table.createdAt
    ),
    // The version of a reconnect and a canvas.
    index("sync_versions_reconnect_idx").on(
      table.personId,
      table.reconnectId,
      table.canvasId
    ),
    // The person cap deletes oldest first.
    index("sync_versions_age_idx").on(
      table.personId,
      table.createdAt,
      table.versionId
    ),
  ]
);

/** One document of a saved version: its two sides and what they say. */
export const syncVersionDocs = sqliteTable(
  "sync_version_docs",
  {
    personId: text("personId").notNull(),
    versionId: text("versionId").notNull(),
    docId: text("docId").notNull(),
    before: blob("before", { mode: "buffer" }),
    copy: blob("copy", { mode: "buffer" }),
    beforeVector: blob("beforeVector", { mode: "buffer" }),
    copyVector: blob("copyVector", { mode: "buffer" }),
    /** A canvas row's node counts. */
    beforeCards: integer("beforeCards"),
    copyCards: integer("copyCards"),
    copyDeleted: integer("copyDeleted", { mode: "boolean" }),
    /** A JSON array of asset ids. A reserved word in SQLite: query it through this column only. */
    references: text("references").notNull(),
    /** Milliseconds: when the row was saved or last filled. */
    savedAt: integer("savedAt").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.personId, table.versionId, table.docId] }),
    // The cleanup pages every row's references.
    index("sync_version_docs_saved_idx").on(
      table.personId,
      table.savedAt,
      table.versionId,
      table.docId
    ),
  ]
);

/**
 * One row per published Web Page (`/api/muse/pages/:id`, open at
 * `/api/pages/:id`): the node's page id, its owner and the two files it
 * shows. The reference to `users` is declared, not enforced: foreign keys are
 * off on the server's connection, as for `media_holders`.
 */
export const publishedPages = sqliteTable(
  "published_pages",
  {
    /** The node's page id: 16 random bytes as base64url, 22 characters. */
    id: text("id").primaryKey(),
    personId: text("personId")
      .notNull()
      .references(() => users.id),
    /** The canvas the page was last published from. */
    canvasId: text("canvasId").notNull(),
    /** SHA-256 hex, as `media_files.hash`. */
    pictureHash: text("pictureHash").notNull(),
    depthHash: text("depthHash").notNull(),
    convention: text("convention", { enum: PAGE_CONVENTIONS }).notNull(),
    /** The picture's name, for the page's title. */
    name: text("name").notNull(),
    /** Milliseconds, as is `updatedAt`. */
    createdAt: integer("createdAt").notNull(),
    updatedAt: integer("updatedAt").notNull(),
  },
  // The sync cleanup lists a person's pages.
  (table) => [index("published_pages_person_idx").on(table.personId)]
);

export const generationBatches = sqliteTable(
  "muse_generation_batches",
  {
    batchId: text("batchId").primaryKey().notNull(),
    personId: text("personId")
      .notNull()
      .references(() => users.id),
    app: text("app").$type<"muse">().notNull().default("muse"),
    world: text("world").notNull(),
    protocol: integer("protocol").notNull(),
    status: text("status").$type<GenerationAdmission["status"]>().notNull(),
    canvasId: text("canvasId"),
    nodeId: text("nodeId"),
    incarnationClient: integer("incarnationClient"),
    incarnationClock: integer("incarnationClock"),
    kind: text("kind").$type<GenerationKind>(),
    digest: text("digest"),
    schemaVersion: integer("schemaVersion"),
    // A historical identity, deliberately independent of the live sync_store row.
    acceptedStoreId: text("acceptedStoreId"),
    acceptedAt: integer("acceptedAt"),
    startedAt: integer("startedAt"),
    timeZone: text("timeZone"),
    stopRequestedAt: integer("stopRequestedAt"),
    phase: text("phase").$type<GenerationBatchProgress["phase"]>(),
    revision: integer("revision").notNull().default(1),
    refusalReceipt: text("refusalReceipt", {
      mode: "json",
    }).$type<GenerationRefusalReceipt>(),
    finalizationReceipt: text("finalizationReceipt", { mode: "json" }).$type<
      GenerationFinalization & { at: number }
    >(),
  },
  (table) => [
    unique().on(table.personId, table.batchId),
    unique().on(table.personId, table.world, table.batchId),
  ]
);

export const generationRuns = sqliteTable(
  "muse_generation_runs",
  {
    runId: text("runId").primaryKey().notNull(),
    batchId: text("batchId").notNull(),
    personId: text("personId").notNull(),
    launchIndex: integer("launchIndex").notNull(),
    kind: text("kind").$type<GenerationKind>(),
    submission: text("submission", { mode: "json" }).$type<GenerationRecord>(),
    recipeVersion: integer("recipeVersion"),
    recipe: text("recipe", { mode: "json" }).$type<GenerationRecord>(),
    acceptedProvenance: text("acceptedProvenance", {
      mode: "json",
    }).$type<GenerationRecord>(),
    outputDecoder: text("outputDecoder", {
      mode: "json",
    }).$type<GenerationRecord>(),
    mock: integer("mock", { mode: "boolean" }),
    providerJobId: text("providerJobId"),
    dispatchedAt: integer("dispatchedAt"),
    bootToken: text("bootToken"),
    finishedAt: integer("finishedAt"),
    execution: text("execution").$type<GenerationExecution>().notNull(),
    output: text("output")
      .$type<GenerationOutput>()
      .notNull()
      .default("pending"),
    delivery: text("delivery")
      .$type<GenerationDelivery>()
      .notNull()
      .default("pending"),
    result: text("result", { mode: "json" }).$type<GenerationResult>(),
    sunoAudio: text("sunoAudio", { mode: "json" }).$type<SunoRunAudio>(),
    deliveryReceipt: text("deliveryReceipt", { mode: "json" }).$type<
      GenerationDeliveryReceipt & { at: number }
    >(),
    diagnostic: text("diagnostic"),
    recoveryDiagnostic: text("recoveryDiagnostic").$type<"store_recovered">(),
    noticeDismissedAt: integer("noticeDismissedAt"),
  },
  (table) => [
    foreignKey({
      columns: [table.personId, table.batchId],
      foreignColumns: [generationBatches.personId, generationBatches.batchId],
    }),
    unique().on(table.batchId, table.launchIndex),
    unique().on(table.personId, table.batchId, table.runId),
    index("muse_generation_runs_owner_idx").on(table.personId, table.runId),
  ]
);

export const generationTargets = sqliteTable(
  "muse_generation_targets",
  {
    personId: text("personId").notNull(),
    world: text("world").notNull(),
    canvasId: text("canvasId").notNull(),
    nodeId: text("nodeId").notNull(),
    incarnationClient: integer("incarnationClient").notNull(),
    incarnationClock: integer("incarnationClock").notNull(),
    activeBatchId: text("activeBatchId"),
  },
  (table) => [
    primaryKey({
      columns: [
        table.personId,
        table.world,
        table.canvasId,
        table.nodeId,
        table.incarnationClient,
        table.incarnationClock,
      ],
    }),
    foreignKey({
      columns: [table.personId, table.world, table.activeBatchId],
      foreignColumns: [
        generationBatches.personId,
        generationBatches.world,
        generationBatches.batchId,
      ],
    }),
  ]
);

export const generationAssets = sqliteTable(
  "muse_generation_assets",
  {
    personId: text("personId").notNull(),
    batchId: text("batchId").notNull(),
    hash: text("hash").notNull(),
    role: text("role").$type<GenerationAssetRole>().notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.personId, table.batchId, table.hash, table.role],
    }),
    foreignKey({
      columns: [table.personId, table.batchId],
      foreignColumns: [generationBatches.personId, generationBatches.batchId],
    }),
    foreignKey({
      columns: [table.personId, table.hash],
      foreignColumns: [mediaHolders.personId, mediaHolders.hash],
    }),
    index("muse_generation_assets_hash_idx").on(table.personId, table.hash),
  ]
);

export const generationCommands = sqliteTable(
  "muse_generation_commands",
  {
    personId: text("personId").notNull(),
    commandId: text("commandId").notNull(),
    batchId: text("batchId").notNull(),
    runId: text("runId").notNull(),
    action: text("action").$type<GenerationActionInput["action"]>().notNull(),
    reply: text("reply", { mode: "json" }).$type<GenerationRecord>().notNull(),
    recordedAt: integer("recordedAt").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.personId, table.commandId] }),
    foreignKey({
      columns: [table.personId, table.batchId, table.runId],
      foreignColumns: [
        generationRuns.personId,
        generationRuns.batchId,
        generationRuns.runId,
      ],
    }),
  ]
);

/** An explicit authorization by one human. Kept apart from login sessions. */
export const museAgentConnections = sqliteTable(
  "muse_agent_connections",
  {
    id: text("id").notNull(),
    personId: text("personId")
      .notNull()
      .references(() => users.id),
    storeId: text("storeId").notNull(),
    clientId: text("clientId").notNull(),
    // Until the first rotation the OAuth reference is the original agent ID.
    credentialReference: text("credentialReference"),
    label: text("label").notNull(),
    connectedAt: integer("connectedAt").notNull(),
    canvasOperations: integer("canvasOperations", { mode: "boolean" })
      .notNull()
      .default(false),
    execution: integer("execution", { mode: "boolean" })
      .notNull()
      .default(false),

    libraryAccess: integer("libraryAccess", { mode: "boolean" })
      .notNull()
      .default(false),
    revokedAt: integer("revokedAt"),
  },
  (table) => [
    primaryKey({ columns: [table.personId, table.storeId, table.id] }),
    unique().on(table.id),
    uniqueIndex("muse_agent_credential_idx").on(table.credentialReference),
  ]
);

/** Sharing and enrollment metadata is scoped to one live incarnation of a store. */
export const museAgentCanvases = sqliteTable(
  "muse_agent_canvases",
  {
    personId: text("personId")
      .notNull()
      .references(() => users.id),
    storeId: text("storeId").notNull(),
    canvasId: text("canvasId").notNull(),
    eligibility: text("eligibility", {
      enum: ["library_view", "enrolling", "eligible"],
    }).notNull(),
    enrollmentId: text("enrollmentId"),
    enrollmentAt: integer("enrollmentAt"),
    sharingRevision: integer("sharingRevision").notNull().default(1),
    audienceRevision: integer("audienceRevision").notNull().default(0),
    feedSequence: integer("feedSequence").notNull().default(0),
    retiredAt: integer("retiredAt"),
  },
  (table) => [
    primaryKey({ columns: [table.personId, table.storeId, table.canvasId] }),
  ]
);

type MuseAgentHandoffTarget = {
  nodeId: string;
  incarnation: NodeIncarnation;
  historyRevision?: string;
};

/** A revoked grant is terminal. A subsequent share creates a fresh grant ID. */
export const museAgentGrants = sqliteTable(
  "muse_agent_grants",
  {
    id: text("id").notNull(),
    personId: text("personId").notNull(),
    storeId: text("storeId").notNull(),
    canvasId: text("canvasId").notNull(),
    connectionId: text("connectionId").notNull(),
    role: text("role", { enum: ["view", "edit"] }).notNull(),
    revision: integer("revision").notNull(),
    selection: text("selection", { mode: "json" })
      .$type<MuseAgentHandoffTarget[]>()
      .notNull(),
    sharedAt: integer("sharedAt").notNull(),
    revokedAt: integer("revokedAt"),
  },
  (table) => [
    primaryKey({
      columns: [table.personId, table.storeId, table.canvasId, table.id],
    }),
    foreignKey({
      columns: [table.personId, table.storeId, table.canvasId],
      foreignColumns: [
        museAgentCanvases.personId,
        museAgentCanvases.storeId,
        museAgentCanvases.canvasId,
      ],
    }),
    foreignKey({
      columns: [table.personId, table.storeId, table.connectionId],
      foreignColumns: [
        museAgentConnections.personId,
        museAgentConnections.storeId,
        museAgentConnections.id,
      ],
    }),
    unique().on(
      table.personId,
      table.storeId,
      table.canvasId,
      table.connectionId,
      table.revision
    ),
    uniqueIndex("muse_agent_grant_active_idx")
      .on(table.personId, table.storeId, table.canvasId, table.connectionId)
      .where(sql`${table.revokedAt} IS NULL`),
  ]
);

export const museAgentManagementReceipts = sqliteTable(
  "muse_agent_management_receipts",
  {
    personId: text("personId").notNull(),
    storeId: text("storeId").notNull(),
    target: text("target").notNull(),
    requestId: text("requestId").notNull(),
    fingerprint: text("fingerprint").notNull(),
    outcome: text("outcome", { mode: "json" }).$type<unknown>().notNull(),
    recordedAt: integer("recordedAt").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.personId, table.storeId, table.target, table.requestId],
    }),
  ]
);

/** A private replacement can collect rows across exchanges without exposing any of them. */
export const museAgentReplacements = sqliteTable(
  "muse_agent_replacements",
  {
    personId: text("personId").notNull(),
    storeId: text("storeId").notNull(),
    canvasId: text("canvasId").notNull(),
    id: text("id").notNull(),
    status: text("status", {
      enum: ["pending", "committed", "cancelled"],
    }).notNull(),
    expectedRows: integer("expectedRows").notNull(),
    baseManifest: text("baseManifest", { mode: "json" })
      .$type<import("@splayflo/sync").SharedCanvasManifest>()
      .notNull(),
    beganAt: integer("beganAt").notNull(),
    expiresAt: integer("expiresAt").notNull(),
    committedAt: integer("committedAt"),
  },
  (table) => [
    primaryKey({
      columns: [table.personId, table.storeId, table.canvasId, table.id],
    }),
    uniqueIndex("muse_agent_replacement_pending_idx")
      .on(table.personId, table.storeId, table.canvasId)
      .where(sql`${table.status} = 'pending'`),
  ]
);

export const museAgentReplacementRows = sqliteTable(
  "muse_agent_replacement_rows",
  {
    personId: text("personId").notNull(),
    storeId: text("storeId").notNull(),
    canvasId: text("canvasId").notNull(),
    replacementId: text("replacementId").notNull(),
    ordinal: integer("ordinal").notNull(),
    docId: text("docId").notNull(),
    update: blob("update", { mode: "buffer" }).notNull(),
  },
  (table) => [
    primaryKey({
      columns: [
        table.personId,
        table.storeId,
        table.canvasId,
        table.replacementId,
        table.ordinal,
      ],
    }),
    foreignKey({
      columns: [
        table.personId,
        table.storeId,
        table.canvasId,
        table.replacementId,
      ],
      foreignColumns: [
        museAgentReplacements.personId,
        museAgentReplacements.storeId,
        museAgentReplacements.canvasId,
        museAgentReplacements.id,
      ],
    }).onDelete("cascade"),
  ]
);

export const museAgentEditReceipts = sqliteTable(
  "muse_agent_edit_receipts",
  {
    personId: text("personId").notNull(),
    storeId: text("storeId").notNull(),
    canvasId: text("canvasId").notNull(),
    grantId: text("grantId").notNull(),
    requestId: text("requestId").notNull(),
    sharingRevision: integer("sharingRevision").notNull(),
    fingerprint: text("fingerprint").notNull(),
    outcome: text("outcome", { mode: "json" }).$type<unknown>().notNull(),
  },
  (table) => [
    primaryKey({
      columns: [
        table.personId,
        table.storeId,
        table.canvasId,
        table.grantId,
        table.requestId,
      ],
    }),
    foreignKey({
      columns: [table.personId, table.storeId, table.canvasId, table.grantId],
      foreignColumns: [
        museAgentGrants.personId,
        museAgentGrants.storeId,
        museAgentGrants.canvasId,
        museAgentGrants.id,
      ],
    }),
  ]
);

export const museAgentActivity = sqliteTable(
  "muse_agent_activity",
  {
    personId: text("personId").notNull(),
    storeId: text("storeId").notNull(),
    canvasId: text("canvasId").notNull(),
    id: text("id").notNull(),
    sharingRevision: integer("sharingRevision").notNull(),
    // Legacy edits only recorded a label. A label cannot identify an agent.
    agentId: text("agentId"),
    label: text("label").notNull(),
    summary: text("summary").notNull(),
    focus: text("focus", { mode: "json" })
      .$type<MuseAgentHandoffTarget[]>()
      .notNull(),
    supersededWires: text("supersededWires", { mode: "json" })
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'`),
    createdAt: integer("createdAt").notNull(),
    undoDeadline: integer("undoDeadline").notNull(),
    inverse: text("inverse", { mode: "json" }).$type<unknown>(),
    undoState: text("undoState", {
      enum: ["available", "undone", "superseded", "expired"],
    })
      .notNull()
      .default("available"),
  },
  (table) => [
    primaryKey({
      columns: [table.personId, table.storeId, table.canvasId, table.id],
    }),
    index("muse_agent_activity_timeline_idx").on(
      table.personId,
      table.storeId,
      table.canvasId,
      table.createdAt,
      table.id
    ),
    foreignKey({
      columns: [table.personId, table.storeId, table.canvasId],
      foreignColumns: [
        museAgentCanvases.personId,
        museAgentCanvases.storeId,
        museAgentCanvases.canvasId,
      ],
    }),
  ]
);

/** Only explicitly typed structural metadata enters the delegated feed. */
export const museAgentFeed = sqliteTable(
  "muse_agent_feed",
  {
    personId: text("personId").notNull(),
    storeId: text("storeId").notNull(),
    canvasId: text("canvasId").notNull(),
    sequence: integer("sequence").notNull(),
    grantId: text("grantId"),
    effect: text("effect", {
      enum: [
        "canvas",
        "history",
        "title",
        "handoff",
        "edit",
        "superseded",
        "undo",
        "restore",
        "replacement",
      ],
    }).notNull(),
    changeId: text("changeId"),
    recordedAt: integer("recordedAt").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.personId, table.storeId, table.canvasId, table.sequence],
    }),
    foreignKey({
      columns: [table.personId, table.storeId, table.canvasId],
      foreignColumns: [
        museAgentCanvases.personId,
        museAgentCanvases.storeId,
        museAgentCanvases.canvasId,
      ],
    }),
    foreignKey({
      columns: [table.personId, table.storeId, table.canvasId, table.grantId],
      foreignColumns: [
        museAgentGrants.personId,
        museAgentGrants.storeId,
        museAgentGrants.canvasId,
        museAgentGrants.id,
      ],
    }),
  ]
);

export const museAgentWires = sqliteTable(
  "muse_agent_wires",
  {
    personId: text("personId").notNull(),
    storeId: text("storeId").notNull(),
    canvasId: text("canvasId").notNull(),
    wireId: text("wireId").notNull(),
    incarnationClient: integer("incarnationClient").notNull(),
    incarnationClock: integer("incarnationClock").notNull(),
    changeId: text("changeId").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [
        table.personId,
        table.storeId,
        table.canvasId,
        table.wireId,
        table.incarnationClient,
        table.incarnationClock,
      ],
    }),
    foreignKey({
      columns: [table.personId, table.storeId, table.canvasId, table.changeId],
      foreignColumns: [
        museAgentActivity.personId,
        museAgentActivity.storeId,
        museAgentActivity.canvasId,
        museAgentActivity.id,
      ],
    }),
  ]
);

/** Versions implicated in a structural agent prompt edit or inverse. */
export const museAgentPromptMutations = sqliteTable(
  "muse_agent_prompt_mutations",
  {
    personId: text("personId").notNull(),
    storeId: text("storeId").notNull(),
    canvasId: text("canvasId").notNull(),
    changeId: text("changeId").notNull(),
    kind: text("kind", { enum: ["edit", "undo"] }).notNull(),
    nodeId: text("nodeId").notNull(),
    incarnationClient: integer("incarnationClient").notNull(),
    incarnationClock: integer("incarnationClock").notNull(),
    field: text("field", { enum: ["context", "user"] }).notNull(),
    beforeRevision: text("beforeRevision").notNull(),
    afterRevision: text("afterRevision").notNull(),
    before: text("before").notNull(),
    after: text("after").notNull(),
    recordedAt: integer("recordedAt").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [
        table.personId,
        table.storeId,
        table.canvasId,
        table.changeId,
        table.kind,
        table.nodeId,
        table.field,
      ],
    }),
    index("muse_agent_prompt_mutations_node_idx").on(
      table.personId,
      table.storeId,
      table.canvasId,
      table.nodeId,
      table.field,
      table.recordedAt
    ),
    foreignKey({
      columns: [table.personId, table.storeId, table.canvasId, table.changeId],
      foreignColumns: [
        museAgentActivity.personId,
        museAgentActivity.storeId,
        museAgentActivity.canvasId,
        museAgentActivity.id,
      ],
    }).onDelete("cascade"),
  ]
);

/** Last admitted attempt for each Chat message. All entry points share the card lock. */
export const museChatTurns = sqliteTable(
  "muse_chat_turns",
  {
    personId: text("personId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    storeId: text("storeId").notNull(),
    nodeId: text("nodeId").notNull(),
    canvasId: text("canvasId").notNull(),
    turnId: text("turnId").notNull(),
    messageId: text("messageId").notNull(),
    state: text("state", {
      enum: [
        "running",
        "delivered",
        "complete",
        "legacy_complete",
        "stopped",
        "failed",
        "interrupted",
      ],
    }).notNull(),
  },
  (table) => [
    primaryKey({
      columns: [
        table.personId,
        table.storeId,
        table.nodeId,
        table.canvasId,
        table.messageId,
      ],
    }),
  ]
);
