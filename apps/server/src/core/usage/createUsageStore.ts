import { eq } from "drizzle-orm";
import { usageRecords } from "@/core/db/schema";
import type { AppDatabase } from "@/core/db/types";
import type { UsageRecordInput } from "./types";

export type UsageStore = {
  record(input: UsageRecordInput): void;
  /** One record per jobId: insert, or update when any copied field differs. */
  upsertJob(
    input: UsageRecordInput & { jobId: string }
  ): "inserted" | "updated" | "unchanged";
};

/** Every field a job's record copies from its row; `createdAt` stays as first written. */
const COPIED_FIELDS = [
  "personId",
  "app",
  "kind",
  "model",
  "host",
  "mock",
  "status",
  "inputTokens",
  "outputTokens",
  "totalTokens",
  "costUsd",
  "hostRequestId",
  "durationMs",
] as const satisfies readonly (keyof UsageRecordInput)[];

/**
 * `usage_records`' only queries. It takes the database handle, as the job
 * service does, so the usage sweep reads job rows and writes records in the
 * same database.
 */
export function createUsageStore(
  db: AppDatabase,
  newId: () => string = () => crypto.randomUUID()
): UsageStore {
  return {
    record(input) {
      db.insert(usageRecords)
        .values({ id: newId(), ...input })
        .run();
    },

    upsertJob(input) {
      const existing = db
        .select()
        .from(usageRecords)
        .where(eq(usageRecords.jobId, input.jobId))
        .get();
      if (existing === undefined) {
        db.insert(usageRecords)
          .values({ id: newId(), ...input })
          .run();
        return "inserted";
      }
      if (COPIED_FIELDS.every((field) => existing[field] === input[field])) {
        return "unchanged";
      }
      db.update(usageRecords)
        .set({
          personId: input.personId,
          app: input.app,
          kind: input.kind,
          model: input.model,
          host: input.host,
          mock: input.mock,
          status: input.status,
          inputTokens: input.inputTokens,
          outputTokens: input.outputTokens,
          totalTokens: input.totalTokens,
          costUsd: input.costUsd,
          hostRequestId: input.hostRequestId,
          durationMs: input.durationMs,
        })
        .where(eq(usageRecords.jobId, input.jobId))
        .run();
      return "updated";
    },
  };
}
