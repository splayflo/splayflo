import { eq } from "drizzle-orm";
import { publishedPages } from "@/core/db/schema";
import type { AppDatabase } from "@/core/db/types";
import { removePage } from "./removePage";
import type { PageStore } from "./types";

/**
 * The published pages' queries, synchronous as bun:sqlite is. A put reads the
 * row and writes it in one transaction, so two publishes of one id never both
 * create it.
 */
export function createPageStore(deps: {
  db: AppDatabase;
  now: () => number;
}): PageStore {
  const { db } = deps;
  const readRow = (id: string) =>
    db.select().from(publishedPages).where(eq(publishedPages.id, id)).get();

  return {
    put: (personId, id, page) =>
      db.transaction((tx) => {
        const existing = tx
          .select({ personId: publishedPages.personId })
          .from(publishedPages)
          .where(eq(publishedPages.id, id))
          .get();
        if (existing !== undefined && existing.personId !== personId) {
          return { outcome: "taken" };
        }
        const updatedAt = deps.now();
        const fields = {
          canvasId: page.canvasId,
          pictureHash: page.pictureHash,
          depthHash: page.depthHash,
          convention: page.convention,
          name: page.name,
          updatedAt,
        };
        if (existing === undefined) {
          tx.insert(publishedPages)
            .values({ id, personId, createdAt: updatedAt, ...fields })
            .run();
          return { outcome: "created", updatedAt };
        }
        tx.update(publishedPages)
          .set(fields)
          .where(eq(publishedPages.id, id))
          .run();
        return { outcome: "replaced", updatedAt };
      }),
    remove: (personId, id) => removePage(db, personId, id),
    read: readRow,
  };
}
