import type { CanvasHistoryRead } from "@splayflo/sync";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { museChatTurns as turns } from "@/core/db/schema";
import type { AppDatabase } from "@/core/db/types";

type State = (typeof turns.$inferSelect)["state"];
export const awaitsChatHistory = (state: State | undefined) =>
  state === "complete" || state === "legacy_complete";
export type ChatTurnStore = ReturnType<typeof createChatTurnStore>;

/** One running turn per card, with durable admission evidence for each message.
 * A legacy client without a canvas id shares the lock with every matching card. */
export function createChatTurnStore(
  db: AppDatabase,
  storeId: string,
  readHistory?: (
    personId: string,
    canvasId: string,
    nodeId: string
  ) => CanvasHistoryRead | null
) {
  const account = (personId: string) =>
    and(eq(turns.personId, personId), eq(turns.storeId, storeId));
  const card = (personId: string, canvasId: string, nodeId: string) =>
    and(
      account(personId),
      eq(turns.canvasId, canvasId),
      eq(turns.nodeId, nodeId)
    );
  const running = (personId: string, canvasId: string, nodeId?: string) =>
    db
      .select()
      .from(turns)
      .where(
        and(
          account(personId),
          nodeId === undefined ? undefined : eq(turns.nodeId, nodeId),
          canvasId
            ? or(eq(turns.canvasId, canvasId), eq(turns.canvasId, ""))
            : undefined,
          eq(turns.state, "running")
        )
      )
      .get();
  const latest = (
    personId: string,
    canvasId: string,
    nodeId: string,
    messageId?: string
  ) =>
    db
      .select()
      .from(turns)
      .where(
        and(
          card(personId, canvasId, nodeId),
          messageId === undefined ? undefined : eq(turns.messageId, messageId)
        )
      )
      .orderBy(sql`rowid desc`)
      .get();
  // A native provider completion has a removal hold until its exact assistant
  // revision reaches the owner's store. An owner who deleted the card in Muse
  // has explicitly discarded it and the hold must not block the rest of the canvas.
  function awaitingDelivery(
    personId: string,
    canvasId: string,
    nodeId?: string,
    readNodeHistory: (id: string) => CanvasHistoryRead | null = (id) =>
      readHistory?.(personId, canvasId, id) ?? null
  ) {
    const pending = db
      .select()
      .from(turns)
      .where(
        and(
          account(personId),
          eq(turns.canvasId, canvasId),
          inArray(turns.state, ["complete", "legacy_complete"]),
          nodeId === undefined ? undefined : eq(turns.nodeId, nodeId)
        )
      )
      .all();
    const histories = new Map<string, CanvasHistoryRead | null>();
    let waiting = false;
    for (const turn of pending) {
      if (!histories.has(turn.nodeId)) {
        histories.set(turn.nodeId, readNodeHistory(turn.nodeId));
      }
      const history = histories.get(turn.nodeId);
      if (history?.kind === "target_gone") {
        continue;
      }
      if (
        history?.kind === "present" &&
        history.record.versions.some(
          (v) =>
            v.id === turn.turnId &&
            v.replyTo === turn.messageId &&
            v.role === "assistant"
        )
      ) {
        db.update(turns)
          .set({ state: "delivered" })
          .where(
            and(
              card(personId, canvasId, turn.nodeId),
              eq(turns.turnId, turn.turnId),
              eq(turns.state, turn.state)
            )
          )
          .run();
      } else {
        waiting = true;
      }
    }
    return waiting;
  }
  return {
    awaitingDelivery,
    acknowledgeLegacy(
      personId: string,
      canvasId: string,
      nodeId: string,
      messageId: string,
      turnId: string
    ) {
      if (running(personId, canvasId, nodeId)) {
        return false;
      }
      return (
        db
          .update(turns)
          .set({ state: "delivered" })
          .where(
            and(
              card(personId, canvasId, nodeId),
              eq(turns.messageId, messageId),
              eq(turns.turnId, turnId),
              eq(turns.state, "legacy_complete")
            )
          )
          .returning({ id: turns.turnId })
          .get() !== undefined
      );
    },
    recover() {
      // Earlier editors recorded a dropped response as stopped, even when the
      // provider had completed. Its delivery is as uncertain as a lost process.
      db.update(turns)
        .set({ state: "interrupted" })
        .where(
          and(
            eq(turns.storeId, storeId),
            inArray(turns.state, ["running", "stopped"])
          )
        )
        .run();
    },
    running,
    latest,
    claim(
      personId: string,
      canvasId: string,
      nodeId: string,
      turnId: string,
      messageId: string,
      retry?: { delivered: boolean; observed: string | null }
    ) {
      return db.transaction(
        () => {
          if (
            running(personId, canvasId, nodeId) ||
            db
              .select({ id: turns.turnId })
              .from(turns)
              .where(
                and(card(personId, canvasId, nodeId), eq(turns.turnId, turnId))
              )
              .get()
          ) {
            return false;
          }
          const prior = latest(personId, canvasId, nodeId, messageId);
          if (messageId && prior) {
            if (
              !retry ||
              retry.observed !== prior.turnId ||
              prior.state === "interrupted"
            ) {
              return false;
            }
            if (
              (prior.state === "delivered" || awaitsChatHistory(prior.state)) &&
              !retry.delivered
            ) {
              return false;
            }
          }
          // Replace moves the message to the end of the card's admission order.
          if (prior) {
            db.delete(turns)
              .where(
                and(
                  card(personId, canvasId, nodeId),
                  eq(turns.messageId, messageId)
                )
              )
              .run();
          }
          db.insert(turns)
            .values({
              personId,
              storeId,
              canvasId,
              nodeId,
              turnId,
              messageId,
              state: "running",
            })
            .run();
          return true;
        },
        { behavior: "immediate" }
      );
    },
    finish(
      personId: string,
      canvasId: string,
      nodeId: string,
      turnId: string,
      state: Exclude<State, "running">
    ) {
      db.update(turns)
        .set({ state })
        .where(
          and(
            card(personId, canvasId, nodeId),
            eq(turns.turnId, turnId),
            eq(turns.state, "running")
          )
        )
        .run();
      if (state === "complete") {
        awaitingDelivery(personId, canvasId, nodeId);
      }
    },
  };
}
