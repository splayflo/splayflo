import { Blob } from "node:buffer";
import { MAX_STORED_MEDIA_BYTES } from "@splayflo/wire";

type Upload = {
  scope: string;
  personId: string;
  name: string;
  kind: "image" | "video" | "audio" | "model";
  size: number;
  hash: string;
  received: number;
  parts: Map<number, Buffer<ArrayBuffer>>;
  result?: Promise<Record<string, unknown>>;
  completed?: boolean;
  expires: number;
};
export function createAgentUploadBuffer() {
  // Short-lived upload bytes have no holder and cannot be read through the media API.
  const entries = new Map<string, Upload>();
  const ttl = 5 * 60_000;
  function expire() {
    for (const [id, entry] of entries) {
      if (entry.expires <= Date.now()) {
        entries.delete(id);
      }
    }
  }
  function lookup(scope: string, id: string) {
    expire();
    const entry = entries.get(id);
    return entry?.scope === scope ? entry : null;
  }
  return {
    start(
      scope: string,
      personId: string,
      name: string,
      kind: Upload["kind"],
      size: number,
      hash: string
    ) {
      expire();
      const active = [...entries.values()].filter((e) => !e.completed);
      const prior = [...entries].find(
        ([, e]) =>
          e.scope === scope &&
          e.kind === kind &&
          e.name === name &&
          e.size === size &&
          e.hash === hash
      );
      if (prior) {
        return { kind: "uploading", id: prior[0], offset: prior[1].received };
      }
      if (
        size < 1 ||
        size > MAX_STORED_MEDIA_BYTES ||
        active.filter((e) => e.personId === personId).length >= 4 ||
        active.reduce((sum, e) => sum + e.size, 0) + size >
          4 * MAX_STORED_MEDIA_BYTES ||
        entries.size >= 64
      ) {
        return { kind: "refused", code: "upload_limit" };
      }
      const id = crypto.randomUUID();
      entries.set(id, {
        scope,
        personId,
        name,
        kind,
        size,
        hash,
        received: 0,
        parts: new Map(),
        expires: Date.now() + ttl,
      });
      const timer = setTimeout(() => entries.delete(id), ttl);
      timer.unref();
      return { kind: "uploading", id, offset: 0 };
    },
    append(scope: string, id: string, offset: number, data: string) {
      const entry = lookup(scope, id);
      if (!entry) {
        return { kind: "refused", code: "unknown_upload" };
      }
      if (entry.result) {
        return { kind: "refused", code: "upload_closed" };
      }
      const part = Buffer.from(data, "base64");
      if (
        !part.length ||
        part.toString("base64") !== data ||
        part.length > 1024 * 1024 ||
        entry.parts.size > 1024 ||
        offset + part.length > entry.size
      ) {
        return { kind: "refused", code: "invalid_chunk" };
      }
      if (offset !== entry.received) {
        if (!entry.parts.get(offset)?.equals(part)) {
          return {
            kind: "refused",
            code: "offset_conflict",
            offset: entry.received,
          };
        }
      } else {
        entry.parts.set(offset, part);
        entry.received += part.length;
      }
      return { kind: "uploading", id, offset: entry.received };
    },
    async finish(
      scope: string,
      id: string,
      save: (
        name: string,
        kind: Upload["kind"],
        file: Blob,
        hash: string
      ) => Promise<Record<string, unknown>>
    ) {
      const e = lookup(scope, id);
      if (!e || e.received !== e.size) {
        return { kind: "refused", code: "incomplete_upload" };
      }
      if (e.result) {
        return e.result;
      }
      e.result = save(e.name, e.kind, new Blob([...e.parts.values()]), e.hash);
      try {
        const result = await e.result;
        if (result.kind === "uploaded") {
          e.parts.clear();
          e.completed = true;
        } else {
          entries.delete(id);
        }
        return result;
      } catch (error) {
        entries.delete(id);
        throw error;
      }
    },
    clear(scope: string, id: string) {
      const entry = lookup(scope, id);
      if (entry?.result) {
        return { kind: "refused", code: "upload_closed" };
      }
      if (entry) {
        entries.delete(id);
      }
      return { kind: "cancelled" };
    },
  };
}
