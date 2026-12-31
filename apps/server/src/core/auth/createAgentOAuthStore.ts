import { and, desc, eq, gt, isNull, lt, or } from "drizzle-orm";
import {
  museAgentConnections,
  museAgentOAuthDecisions,
  oauthAccessTokens,
  oauthClientResources,
  oauthClients,
  oauthRefreshTokens,
  oauthResources,
  users,
} from "@/core/db/schema";
import type { AppDatabase } from "@/core/db/types";
import type { AgentActor } from "@/domains/muse/agentAccess/types";
import {
  AGENT_ACCESS_PREFIX,
  AGENT_CLIENT_ID,
  AGENT_CLIENT_NAME,
  AGENT_GRANT_TYPES,
  AGENT_REFRESH_PREFIX,
  AGENT_SCOPE,
  AGENT_SCOPES,
  agentOAuthCallbacks,
  hashAgentOAuthValue,
} from "./agentOAuthConfig";
import type { AllowedEmailsStore } from "./createAllowedEmailsStore";

type OAuthStoreDeps = {
  db: AppDatabase;
  allowed: AllowedEmailsStore;
  storeId: string;
  resource: string;
  now: () => number;
};

function matchesList(value: string | null, expected: string): boolean {
  if (value === null) {
    return false;
  }
  try {
    const list: unknown = JSON.parse(value);
    return Array.isArray(list) && list.includes(expected);
  } catch {
    return false;
  }
}

function tokenDigest(value: string, prefix: string): string | null {
  if (!value.startsWith(prefix)) {
    return null;
  }
  const token = value.slice(prefix.length);
  return /^[a-zA-Z0-9]{32}$/.test(token) ? hashAgentOAuthValue(token) : null;
}

function registerClient(db: AppDatabase, resource: string) {
  const redirectUris = JSON.stringify(agentOAuthCallbacks(resource));
  db.transaction((tx) => {
    tx.insert(oauthClients)
      .values({
        id: AGENT_CLIENT_ID,
        clientId: AGENT_CLIENT_ID,
        name: AGENT_CLIENT_NAME,
        redirectUris,
        applicationType: "native",
        tokenEndpointAuthMethod: "none",
        scopes: JSON.stringify(AGENT_SCOPES),
        grantTypes: JSON.stringify(AGENT_GRANT_TYPES),
        requirePKCE: true,
      })
      .onConflictDoUpdate({
        target: oauthClients.clientId,
        set: { redirectUris },
      })
      .run();
    // Seeding the link with the client leaves provider resource checks enabled.
    tx.insert(oauthResources)
      .values({
        id: crypto.randomUUID(),
        identifier: resource,
        name: "Muse Agent",
      })
      .onConflictDoNothing()
      .run();
    tx.insert(oauthClientResources)
      .values({
        id: crypto.randomUUID(),
        clientId: AGENT_CLIENT_ID,
        resourceId: resource,
      })
      .onConflictDoNothing()
      .run();
  });
}

export function createAgentOAuthStore({
  db,
  allowed,
  storeId,
  resource,
  now,
}: OAuthStoreDeps) {
  registerClient(db, resource);

  function hasStanding(personId: string): boolean {
    const user = db
      .select({ email: users.email, banned: users.banned })
      .from(users)
      .where(eq(users.id, personId))
      .get();
    return (
      user !== undefined &&
      user.banned !== true &&
      allowed.get(user.email)?.kind === "person"
    );
  }

  const agents = museAgentConnections;
  const active = (personId: string) =>
    and(
      eq(agents.personId, personId),
      eq(agents.storeId, storeId),
      eq(agents.clientId, AGENT_CLIENT_ID),
      isNull(agents.revokedAt)
    );
  const current = (personId: string, reference: string) =>
    and(
      active(personId),
      or(
        eq(agents.credentialReference, reference),
        and(isNull(agents.credentialReference), eq(agents.id, reference))
      )
    );

  function activeConnection(personId: string, reference: string) {
    if (!hasStanding(personId)) {
      return undefined;
    }
    return db
      .select({ id: agents.id })
      .from(agents)
      .where(current(personId, reference))
      .get();
  }

  // The form identifies the credential the owner saw, even when two agents
  // share a name. A stale selection can't replace a more recent credential.
  function rotationChoices(personId: string, interaction: string) {
    return db
      .select()
      .from(agents)
      .where(active(personId))
      .orderBy(desc(agents.connectedAt), desc(agents.id))
      .all()
      .map(
        ({
          id,
          label,
          libraryAccess,
          canvasOperations,
          execution,
          credentialReference,
        }) => {
          const reference = credentialReference ?? id;
          const key = hashAgentOAuthValue(`${interaction}:${reference}`);
          return {
            reference,
            option: {
              id,
              label,
              libraryAccess,
              canvasOperations,
              execution,
              key,
            },
          };
        }
      );
  }

  function acceptedDecision(personId: string, id: string) {
    if (!hasStanding(personId)) {
      return undefined;
    }
    return db
      .select({
        label: museAgentOAuthDecisions.label,
        replaceReference: museAgentOAuthDecisions.replaceReference,
        libraryAccess: museAgentOAuthDecisions.libraryAccess,
        canvasOperations: museAgentOAuthDecisions.canvasOperations,
        execution: museAgentOAuthDecisions.execution,
      })
      .from(museAgentOAuthDecisions)
      .where(
        and(
          eq(museAgentOAuthDecisions.id, id),
          eq(museAgentOAuthDecisions.personId, personId),
          eq(museAgentOAuthDecisions.storeId, storeId),
          eq(museAgentOAuthDecisions.accepted, true),
          gt(museAgentOAuthDecisions.expiresAt, now())
        )
      )
      .get();
  }

  function resolveActor(
    value: string,
    purpose: "access" | "refresh"
  ): AgentActor | null {
    const access = purpose === "access";
    const digest = tokenDigest(
      value,
      access ? AGENT_ACCESS_PREFIX : AGENT_REFRESH_PREFIX
    );
    if (digest === null) {
      return null;
    }
    const tokens = access ? oauthAccessTokens : oauthRefreshTokens;
    const token = db
      .select({
        personId: tokens.userId,
        reference: tokens.referenceId,
        scopes: tokens.scopes,
        resources: tokens.resources,
        expiresAt: tokens.expiresAt,
      })
      .from(tokens)
      .where(
        and(
          eq(tokens.token, digest),
          eq(tokens.clientId, AGENT_CLIENT_ID),
          isNull(tokens.revoked)
        )
      )
      .get();
    if (
      !(token?.personId && token.reference) ||
      token.expiresAt.getTime() <= now() ||
      !matchesList(token.resources, resource) ||
      !matchesList(token.scopes, AGENT_SCOPE)
    ) {
      return null;
    }
    const connection = activeConnection(token.personId, token.reference);
    if (!connection) {
      return null;
    }
    return {
      personId: token.personId,
      storeId,
      connectionId: connection.id,
      credentialReference: token.reference,
      credentialExpiresAt: token.expiresAt.getTime(),
    };
  }

  return {
    rotationChoices,
    stillActive(actor: AgentActor) {
      return (
        activeConnection(
          actor.personId,
          actor.credentialReference ?? actor.connectionId
        )?.id === actor.connectionId
      );
    },
    hasStanding,
    consentAccepted: (personId: string, id: string) =>
      acceptedDecision(personId, id) !== undefined,
    decide(input: {
      id: string;
      personId: string;
      expiresAt: number;
      accepted: boolean;
      label?: string;
      replaceReference?: string;
      libraryAccess: boolean;
      canvasOperations?: boolean;
      execution?: boolean;
    }) {
      return db.transaction((tx) => {
        tx.delete(museAgentOAuthDecisions)
          .where(lt(museAgentOAuthDecisions.expiresAt, now()))
          .run();
        return (
          tx
            .insert(museAgentOAuthDecisions)
            .values({ ...input, storeId })
            .onConflictDoNothing()
            .returning({ id: museAgentOAuthDecisions.id })
            .get() !== undefined
        );
      });
    },
    activate(personId: string, id: string): boolean {
      return db.transaction((tx) => {
        const decision = acceptedDecision(personId, id);
        if (!decision) {
          return false;
        }
        const previous = decision.replaceReference;
        if (previous !== null) {
          // Compare and swap only after the provider has issued the new
          // credentials. A concurrent disconnect or another exchange wins.
          const replaced = tx
            .update(agents)
            .set({ credentialReference: id })
            .where(current(personId, previous))
            .returning({ id: agents.id })
            .get();
          if (!replaced) {
            return false;
          }
          for (const tokens of [oauthAccessTokens, oauthRefreshTokens]) {
            tx.update(tokens)
              .set({ revoked: new Date(now()) })
              .where(
                and(
                  eq(tokens.userId, personId),
                  eq(tokens.clientId, AGENT_CLIENT_ID),
                  eq(tokens.referenceId, previous),
                  isNull(tokens.revoked)
                )
              )
              .run();
          }
          return true;
        }
        return (
          tx
            .insert(agents)
            .values({
              id,
              personId,
              storeId,
              clientId: AGENT_CLIENT_ID,
              label:
                decision.label ?? `${AGENT_CLIENT_NAME} · ${id.slice(0, 6)}`,
              connectedAt: now(),
              libraryAccess: decision.libraryAccess,
              canvasOperations: decision.canvasOperations,
              execution: decision.execution,
            })
            .onConflictDoNothing()
            .returning({ id: agents.id })
            .get() !== undefined
        );
      });
    },
    resolveActor,
  };
}
