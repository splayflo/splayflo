import type {
  GenerationAck,
  GenerationAction,
  GenerationDiagnostic,
  GenerationEvent,
  GenerationTarget,
  GenerationTextEvent,
  GenerationTextSnapshot,
} from "@splayflo/wire";
import type { ReadableAtom } from "nanostores";
import type {
  GenerationCommandSession,
  GenerationOutbox,
  GenerationRemoteFailure,
} from "@/storage/synced/types";

type GenerationNodeScope = GenerationCommandSession & { signal: AbortSignal };

export type GenerationNodeState =
  | { kind: "reconnecting"; bridge?: GenerationCommandSession }
  | { kind: "bridge" | "recovery" | "server"; scope: GenerationNodeScope };

type GenerationNodeEvent =
  | { type: "open"; scope: GenerationNodeScope }
  | { type: "lost"; scope: GenerationNodeScope }
  | { type: "generation"; scope: GenerationNodeScope; value: GenerationEvent }
  | {
      type: "generation-text";
      scope: GenerationNodeScope;
      value: GenerationTextEvent;
    };

type RequestScope = {
  session: GenerationCommandSession;
  batchId: string;
  signal: AbortSignal;
};

type Reply<Value> =
  | {
      kind: "reply";
      value: Value;
      diagnostic?: GenerationDiagnostic;
      sunoAudio?: true;
    }
  | GenerationRemoteFailure;

export type GenerationNodeTransport = {
  $state: {
    get: ReadableAtom<GenerationNodeState>["get"];
    listen: (observer: () => void) => () => void;
  };
  session: () => GenerationNodeScope | null;
  sunoRecoverySession?: () => GenerationNodeScope | null;
  recoverSuno?: (
    request: RequestScope & {
      target?: GenerationTarget;
      action: { kind: "stop" } | { kind: GenerationAction; runId: string };
    }
  ) => Promise<void>;
  markKnown: (scope: GenerationCommandSession) => void;
  outbox: () => Promise<
    Pick<
      GenerationOutbox,
      "personId" | "signal" | "receipt" | "list" | "onCommand"
    > &
      Partial<Pick<GenerationOutbox, "acknowledgeUncertainSubmit">> & {
        enqueueSubmit: (
          ...args: Parameters<GenerationOutbox["enqueueSubmit"]>
        ) => Promise<unknown>;
      }
  >;
  listen: (observer: (event: GenerationNodeEvent) => void) => () => void;
  read: (
    request: RequestScope
  ) => Promise<Reply<GenerationAck> | { kind: "missing" }>;
  text: (
    request: RequestScope & { runId: string }
  ) => Promise<Reply<GenerationTextSnapshot>>;
  enqueueStop: (
    ...args: Parameters<GenerationOutbox["enqueueStop"]>
  ) => Promise<unknown>;
  enqueueAction: (
    ...args: Parameters<GenerationOutbox["enqueueAction"]>
  ) => Promise<unknown>;
};

export function sameGenerationTarget(
  a: GenerationTarget,
  b: GenerationTarget
): boolean {
  return (
    a.canvasId === b.canvasId &&
    a.nodeId === b.nodeId &&
    a.kind === b.kind &&
    a.incarnation.client === b.incarnation.client &&
    a.incarnation.clock === b.incarnation.clock
  );
}
