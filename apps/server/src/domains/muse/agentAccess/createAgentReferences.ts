import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import type { NodeIncarnation } from "@splayflo/sync";

type Bound = {
  connectionId: string;
  storeId: string;
  canvasId: string;
  grantId: string;
  sharingRevision: number;
};

export type AgentCanvasReference = Bound & { kind: "canvas" };
export type AgentCursorReference = Bound & { kind: "cursor"; sequence: number };
export type AgentPageReference = Bound & {
  kind: "page";
  query: string;
  through: number;
  from: number | null;
  offset: number;
};
export type AgentPreviewReference = Bound & {
  kind: "preview";
  nodeId: string;
  incarnation: NodeIncarnation;
  versionId: string;
  assetId: string;
};

export type AgentReference =
  | (Bound & {
      kind: "chat";
      nodeId: string;
      turn: string;
      revision: string;
      mock: boolean;
      at: number;
    })
  | (Bound & { kind: "clipboard"; receipt: string })
  | (Bound & { kind: "file"; hash: string; revision: string })
  | (Bound & {
      kind: "run";
      nodeId: string;
      batchId: string;
      revision: string;
      mock: boolean;
    })
  | (Bound & { kind: "upload"; media: Record<string, unknown> })
  | AgentCanvasReference
  | (Bound & { kind: "discovery"; titleRevision: string })
  | AgentCursorReference
  | AgentPageReference
  | AgentPreviewReference;

const NONCE_BYTES = 12;
const TAG_BYTES = 16;
const AAD = "Muse agent reference v1";
const MAX_TOKEN = 4096;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isOrdinal(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isReference(value: unknown): value is AgentReference {
  if (
    !(
      isRecord(value) &&
      typeof value.connectionId === "string" &&
      typeof value.storeId === "string" &&
      typeof value.canvasId === "string" &&
      typeof value.grantId === "string" &&
      isOrdinal(value.sharingRevision)
    )
  ) {
    return false;
  }
  switch (value.kind) {
    case "chat":
      return (
        typeof value.nodeId === "string" &&
        typeof value.turn === "string" &&
        typeof value.revision === "string" &&
        typeof value.mock === "boolean" &&
        isOrdinal(value.at)
      );
    case "clipboard":
      return typeof value.receipt === "string" && value.receipt.length <= 128;
    case "file":
      return (
        typeof value.hash === "string" &&
        /^[a-f0-9]{64}$/u.test(value.hash) &&
        typeof value.revision === "string"
      );
    case "run":
      return (
        typeof value.nodeId === "string" &&
        typeof value.batchId === "string" &&
        typeof value.revision === "string" &&
        typeof value.mock === "boolean"
      );
    case "upload":
      return (
        isRecord(value.media) &&
        typeof value.media.assetId === "string" &&
        /^[a-f0-9]{64}$/u.test(value.media.assetId)
      );
    case "canvas":
      return true;
    case "discovery":
      return (
        typeof value.titleRevision === "string" &&
        /^[A-Za-z0-9_-]{43}$/u.test(value.titleRevision)
      );
    case "cursor":
      return isOrdinal(value.sequence);
    case "page":
      return (
        typeof value.query === "string" &&
        isOrdinal(value.through) &&
        (value.from === null || isOrdinal(value.from)) &&
        isOrdinal(value.offset)
      );
    case "preview":
      return (
        typeof value.nodeId === "string" &&
        isRecord(value.incarnation) &&
        isOrdinal(value.incarnation.client) &&
        isOrdinal(value.incarnation.clock) &&
        typeof value.versionId === "string" &&
        typeof value.assetId === "string" &&
        /^[a-f0-9]{64}$/u.test(value.assetId)
      );
    default:
      return false;
  }
}

/** Encrypts both identities and cursor state. Every decoded binding is rechecked against SQLite. */
export function createAgentReferences(secret: string) {
  const key = createHash("sha256").update(AAD).update(secret).digest();
  return {
    seal(value: AgentReference): string {
      const nonce = randomBytes(NONCE_BYTES);
      const cipher = createCipheriv("aes-256-gcm", key, nonce).setAAD(
        Buffer.from(AAD)
      );
      const body = Buffer.concat([
        cipher.update(JSON.stringify(value), "utf8"),
        cipher.final(),
      ]);
      return Buffer.concat([nonce, cipher.getAuthTag(), body]).toString(
        "base64url"
      );
    },
    open(token: string): AgentReference | null {
      if (token.length > MAX_TOKEN || !/^[A-Za-z0-9_-]+$/u.test(token)) {
        return null;
      }
      const bytes = Buffer.from(token, "base64url");
      if (
        bytes.length <= NONCE_BYTES + TAG_BYTES ||
        bytes.toString("base64url") !== token
      ) {
        return null;
      }
      try {
        const cipher = createDecipheriv(
          "aes-256-gcm",
          key,
          bytes.subarray(0, NONCE_BYTES)
        );
        cipher.setAAD(Buffer.from(AAD));
        cipher.setAuthTag(bytes.subarray(NONCE_BYTES, NONCE_BYTES + TAG_BYTES));
        const plaintext = Buffer.concat([
          cipher.update(bytes.subarray(NONCE_BYTES + TAG_BYTES)),
          cipher.final(),
        ]);
        const value: unknown = JSON.parse(plaintext.toString("utf8"));
        return isReference(value) ? value : null;
      } catch {
        return null;
      }
    },
  };
}
