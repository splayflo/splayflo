import { and, desc, eq, isNull, or } from "drizzle-orm";
import { mediaHolders, museAgentFeed } from "@/core/db/schema";
import type { AppDatabase } from "@/core/db/types";
import { catalogGrant } from "@/core/llm/contracts/catalogGrant";
import type { GenerationRouteDeps } from "@/domains/muse/generation/createGenerationRoutes";
import type { MediaStore } from "@/domains/muse/media/types";
import type { createAgentAccess } from "./createAgentAccess";
import type { createAgentEdits } from "./createAgentEdits";
import {
  type AgentCanvasReference,
  type AgentReference,
  createAgentReferences,
} from "./createAgentReferences";
import type { loadAgentPreview } from "./loadAgentPreview";
import type { AgentActor, AgentCanvasRead } from "./types";

export function matches(a: AgentReference, b: AgentReference): boolean {
  return (
    a.connectionId === b.connectionId &&
    a.storeId === b.storeId &&
    a.canvasId === b.canvasId &&
    a.grantId === b.grantId &&
    a.sharingRevision === b.sharingRevision
  );
}

export function binding(context: AgentCanvasRead): AgentCanvasReference {
  return {
    kind: "canvas",
    connectionId: context.connection.id,
    storeId: context.canvas.storeId,
    canvasId: context.canvas.canvasId,
    grantId: context.referenceGrantId,
    sharingRevision: context.canvas.sharingRevision,
  };
}

export const unavailable = () => ({
  kind: "refused" as const,
  code: "unavailable",
});
export type AgentToolDeps = {
  db: AppDatabase;
  access: ReturnType<typeof createAgentAccess>;
  edits: ReturnType<typeof createAgentEdits>;
  media: Pick<MediaStore, "open"> & Partial<Pick<MediaStore, "put">>;
  origin: string;
  referenceSecret: string;
  generation?: GenerationRouteDeps;
  usage?: import("@/core/usage/createUsageStore").UsageStore;
  preview?: typeof loadAgentPreview;
};

export function createAgentToolContext(deps: AgentToolDeps) {
  const { db, access, edits } = deps;
  // Only for new requests. Reading an existing receipt never depends on discovery.
  async function loadCatalog() {
    if (!deps.generation) {
      return null;
    }
    try {
      const { fallback } = await catalogGrant();
      return { fallback, registry: await deps.generation.registryFor() };
    } catch {
      return null;
    }
  }
  const refs = createAgentReferences(deps.referenceSecret);
  const feed = museAgentFeed;
  const origin = new URL(deps.origin).origin;
  const visible = (context: AgentCanvasRead) =>
    and(
      eq(feed.personId, context.canvas.personId),
      eq(feed.storeId, context.canvas.storeId),
      eq(feed.canvasId, context.canvas.canvasId),
      or(isNull(feed.grantId), eq(feed.grantId, context.grant.id))
    );
  const latest = (context: AgentCanvasRead) =>
    db
      .select({ sequence: feed.sequence })
      .from(feed)
      .where(visible(context))
      .orderBy(desc(feed.sequence))
      .limit(1)
      .get()?.sequence ?? 0;
  const holds = (personId: string, hash: string): boolean =>
    db
      .select({ hash: mediaHolders.hash })
      .from(mediaHolders)
      .where(
        and(eq(mediaHolders.personId, personId), eq(mediaHolders.hash, hash))
      )
      .get() !== undefined;
  const readCanvas = (actor: AgentActor, reference: string) => {
    const parsed = refs.open(reference);
    if (
      parsed?.kind !== "canvas" ||
      parsed.connectionId !== actor.connectionId ||
      parsed.storeId !== actor.storeId
    ) {
      return null;
    }
    return parsed;
  };
  function authorized<T>(
    actor: AgentActor,
    token: string,
    role: "edit" | "view",
    run: (context: AgentCanvasRead) => T
  ) {
    const ref = readCanvas(actor, token);
    if (!ref) {
      return null;
    }
    const result = access.withAuthority(
      actor,
      ref.canvasId,
      { grantId: ref.grantId, role },
      (context) =>
        matches(binding(context), ref) &&
        context.connection.canvasOperations &&
        context.connection.libraryAccess
          ? run(context)
          : null
    );
    if (result) {
      access.announce(result.events);
    }
    return result?.value ?? null;
  }
  return {
    deps,
    db,
    access,
    edits,
    refs,
    feed,
    origin,
    visible,
    latest,
    holds,
    readCanvas,
    authorized,
    loadCatalog,
  };
}
export type AgentToolContext = ReturnType<typeof createAgentToolContext>;
