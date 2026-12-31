import { and, eq, like, lte } from "drizzle-orm";
import {
  museAgentActivity,
  museAgentManagementReceipts,
  museAgentPromptMutations,
  museAgentReplacementRows,
  museAgentReplacements,
} from "@/core/db/schema";
import type { AppDatabase } from "@/core/db/types";

export const RECOVERY_HISTORY_MS = 30 * 24 * 60 * 60 * 1000;

/** Reaps expired content without expiring retry receipts or agent wire identities. */
export function pruneAgentPrivateData(db: AppDatabase, now: number): void {
  db.transaction((tx) => {
    tx.update(museAgentActivity)
      .set({ undoState: "expired", inverse: null })
      .where(
        and(
          eq(museAgentActivity.undoState, "available"),
          lte(museAgentActivity.undoDeadline, now)
        )
      )
      .run();
    tx.delete(museAgentManagementReceipts)
      .where(
        and(
          like(museAgentManagementReceipts.target, "clipboard:%"),
          lte(museAgentManagementReceipts.recordedAt, now - RECOVERY_HISTORY_MS)
        )
      )
      .run();
    tx.delete(museAgentPromptMutations)
      .where(
        lte(museAgentPromptMutations.recordedAt, now - RECOVERY_HISTORY_MS)
      )
      .run();
    const expired = tx
      .update(museAgentReplacements)
      .set({ status: "cancelled" })
      .where(
        and(
          eq(museAgentReplacements.status, "pending"),
          lte(museAgentReplacements.expiresAt, now)
        )
      )
      .returning({
        personId: museAgentReplacements.personId,
        storeId: museAgentReplacements.storeId,
        canvasId: museAgentReplacements.canvasId,
        id: museAgentReplacements.id,
      })
      .all();
    for (const { personId, storeId, canvasId, id } of expired) {
      tx.delete(museAgentReplacementRows)
        .where(
          and(
            eq(museAgentReplacementRows.personId, personId),
            eq(museAgentReplacementRows.storeId, storeId),
            eq(museAgentReplacementRows.canvasId, canvasId),
            eq(museAgentReplacementRows.replacementId, id)
          )
        )
        .run();
    }
  });
}
