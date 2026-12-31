import type { Database } from "bun:sqlite";
import type { SyncEvent } from "@splayflo/sync";
import type {
  AgentActivityEvent,
  GenerationEvent,
  GenerationTextEvent,
} from "@splayflo/wire";
import { checkAccess } from "@/core/auth/checkAccess";
import type { Person } from "@/core/auth/types";
import { readVideoJob } from "@/domains/muse/store/sql/readVideoJob";

export type EventSink = {
  person: Person;
  /** A job doorbell. */
  send(jobId: string): void;
  /** A change to one of the person's synced documents. */
  sync(event: SyncEvent): void;
  agentActivity?(event: AgentActivityEvent): void;
  generation?(event: GenerationEvent | GenerationTextEvent): void;
  close(): void;
};

export type EventHub = {
  add(sink: EventSink): (() => void) | null;
  announce(jobId: string): void;
  /** Sends a sync event to every stream of the document's owner, the sending tab's included. */
  announceSync(event: SyncEvent): void;
  announceAgentActivity(personId: string, event: AgentActivityEvent): void;
  announceGeneration(
    personId: string,
    event: GenerationEvent | GenerationTextEvent
  ): void;
  close(): void;
  closed(): boolean;
};

/**
 * The open event streams of this process (`GET /api/muse/events`, one per
 * tab). A doorbell names a job only to the people `checkAccess` lets see it:
 * its owner, or admins for a row with no owner (made before phase 2). A sync
 * event reaches only the streams of the person whose document it is.
 */
export function createEventHub(deps: { sqlite: Database }): EventHub {
  const sinks = new Set<EventSink>();
  let isClosed = false;

  return {
    add(sink) {
      if (isClosed) {
        return null;
      }
      sinks.add(sink);
      return () => {
        sinks.delete(sink);
      };
    },
    announce(jobId) {
      if (sinks.size === 0) {
        return;
      }
      const row = readVideoJob(deps.sqlite, jobId);
      if (row === null) {
        return;
      }
      for (const sink of [...sinks]) {
        if (!checkAccess(sink.person, { kind: "job", ownerId: row.ownerId })) {
          continue;
        }
        try {
          sink.send(jobId);
        } catch {
          sinks.delete(sink);
        }
      }
    },
    announceSync(event) {
      for (const sink of [...sinks]) {
        if (
          !checkAccess(sink.person, { kind: "doc", ownerId: event.personId })
        ) {
          continue;
        }
        try {
          sink.sync(event);
        } catch {
          sinks.delete(sink);
        }
      }
    },
    announceAgentActivity(personId, event) {
      for (const sink of [...sinks]) {
        if (
          sink.person.kind !== "person" ||
          sink.person.development ||
          !checkAccess(sink.person, { kind: "doc", ownerId: personId })
        ) {
          continue;
        }
        try {
          sink.agentActivity?.(event);
        } catch {
          sinks.delete(sink);
        }
      }
    },
    announceGeneration(personId, event) {
      for (const sink of [...sinks]) {
        if (sink.person.id === personId) {
          try {
            sink.generation?.(event);
          } catch {
            sinks.delete(sink);
          }
        }
      }
    },
    close() {
      isClosed = true;
      for (const sink of [...sinks]) {
        sinks.delete(sink);
        sink.close();
      }
    },
    closed: () => isClosed,
  };
}
