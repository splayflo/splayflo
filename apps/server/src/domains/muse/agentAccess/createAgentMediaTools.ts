import { Blob } from "node:buffer";
import { sharedCanvasRevision } from "@splayflo/sync";
import { measureGenerationMedia } from "@/domains/muse/generation/measureGenerationMedia";
import { agentNodeMedia } from "./agentNodeMedia";
import {
  type AgentToolContext,
  binding,
  matches,
  unavailable,
} from "./createAgentToolContext";
import { createAgentUploadBuffer } from "./createAgentUploadBuffer";
import type { AgentActor } from "./types";

export function createAgentMediaTools({
  deps,
  authorized,
  refs,
  holds,
}: AgentToolContext) {
  const uploads = createAgentUploadBuffer();
  async function saveUpload(
    actor: AgentActor,
    canvas: string,
    name: string,
    kind: "image" | "video" | "audio" | "model",
    file: Blob,
    expectedHash?: string
  ) {
    if (!deps.media.put) {
      return unavailable();
    }
    const parsed = await measureGenerationMedia({
      kind,
      name,
      file,
      expectedHash,
    });
    if (!parsed.ok) {
      return { kind: "refused", code: "invalid_media" };
    }
    if (!authorized(actor, canvas, "edit", () => true)) {
      return unavailable();
    }
    const body = new Response(file).body;
    if (!body) {
      return unavailable();
    }
    const lostAccess = new Error("Upload authority changed");
    const saved = await deps.media
      .put(actor.personId, parsed.media.assetId, body, (commit) => {
        if (
          !authorized(actor, canvas, "edit", () => {
            commit();
            return true;
          })
        ) {
          throw lostAccess;
        }
      })
      .catch((cause: unknown) => {
        if (cause === lostAccess) {
          return null;
        }
        throw cause;
      });
    if (!saved) {
      return unavailable();
    }
    if (!saved.ok) {
      return { kind: "refused", code: saved.code };
    }
    return (
      authorized(actor, canvas, "edit", (ctx) => ({
        kind: "uploaded",
        upload: refs.seal({
          ...binding(ctx),
          kind: "upload",
          media: { ...parsed.media },
        }),
        media: parsed.media,
      })) ?? unavailable()
    );
  }
  return {
    async uploadPart(
      actor: AgentActor,
      canvas: string,
      action:
        | {
            kind: "start";
            name: string;
            type: "image" | "video" | "audio" | "model";
            size: number;
            hash: string;
          }
        | { kind: "append"; id: string; offset: number; data: string }
        | { kind: "finish" | "cancel"; id: string }
    ) {
      const scope = authorized(actor, canvas, "edit", (ctx) =>
        sharedCanvasRevision(binding(ctx))
      );
      if (!scope) {
        return unavailable();
      }
      if (action.kind === "start") {
        return uploads.start(
          scope,
          actor.personId,
          action.name,
          action.type,
          action.size,
          action.hash
        );
      }
      if (action.kind === "append") {
        return uploads.append(scope, action.id, action.offset, action.data);
      }
      if (action.kind === "cancel") {
        return uploads.clear(scope, action.id);
      }
      const saved = await uploads.finish(
        scope,
        action.id,
        (name, kind, file, hash) =>
          saveUpload(actor, canvas, name, kind, file, hash)
      );
      return authorized(
        actor,
        canvas,
        "edit",
        (ctx) => sharedCanvasRevision(binding(ctx)) === scope
      )
        ? saved
        : unavailable();
    },
    async upload(
      actor: AgentActor,
      canvas: string,
      name: string,
      kind: "image" | "video" | "audio" | "model",
      base64: string
    ) {
      if (!(deps.media.put && authorized(actor, canvas, "edit", () => true))) {
        return unavailable();
      }
      const bytes = Buffer.from(base64, "base64");
      if (!bytes.length || bytes.toString("base64") !== base64) {
        return { kind: "refused", code: "invalid_media" };
      }
      return saveUpload(actor, canvas, name, kind, new Blob([bytes]));
    },
    async exportFile(
      actor: AgentActor,
      canvas: string,
      reference: string,
      offset: number
    ) {
      const token = refs.open(reference);
      if (token?.kind !== "file") {
        return unavailable();
      }
      const allowed = () =>
        authorized(
          actor,
          canvas,
          "view",
          (ctx) =>
            matches(binding(ctx), token) &&
            holds(actor.personId, token.hash) &&
            sharedCanvasRevision(ctx.tx.readManifest()) === token.revision
        );
      if (!allowed()) {
        return unavailable();
      }
      const file = await deps.media.open(token.hash);
      if (!file || offset >= file.byteLength) {
        return { kind: "refused", code: "range_unavailable" };
      }
      const end = Math.min(offset + 256 * 1024, file.byteLength);
      const bytes = await Bun.file(file.path).slice(offset, end).arrayBuffer();
      return bytes.byteLength === end - offset && allowed()
        ? {
            kind: "media",
            offset,
            nextOffset: end < file.byteLength ? end : null,
            data: Buffer.from(bytes).toString("base64"),
          }
        : unavailable();
    },
    async readMedia(
      actor: AgentActor,
      canvas: string,
      node: string,
      offset: number,
      version?: string
    ) {
      const current = () =>
        authorized(actor, canvas, "view", (ctx) => {
          const file = agentNodeMedia(ctx, node, version);
          return file && holds(actor.personId, file.assetId) ? file : null;
        });
      const media = current();
      if (!media) {
        return unavailable();
      }
      const file = await deps.media.open(media.assetId);
      if (
        !file ||
        file.byteLength !== media.size ||
        offset >= file.byteLength
      ) {
        return { kind: "refused", code: "range_unavailable" };
      }
      const end = Math.min(offset + 256 * 1024, file.byteLength);
      const bytes = await Bun.file(file.path).slice(offset, end).arrayBuffer();
      if (
        bytes.byteLength !== end - offset ||
        current()?.assetId !== media.assetId
      ) {
        return unavailable();
      }
      return {
        kind: "media",
        media,
        offset,
        nextOffset: end < file.byteLength ? end : null,
        data: Buffer.from(bytes).toString("base64"),
      };
    },
  };
}
