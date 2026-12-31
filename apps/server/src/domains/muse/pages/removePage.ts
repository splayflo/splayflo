import { and, eq } from "drizzle-orm";
import { publishedPages } from "@/core/db/schema";
import type { AppDatabase } from "@/core/db/types";

/** Deletes the person's page of that id; another person's, or one already gone, is left as it is. */
export function removePage(
  db: AppDatabase,
  personId: string,
  id: string
): void {
  db.delete(publishedPages)
    .where(
      and(eq(publishedPages.id, id), eq(publishedPages.personId, personId))
    )
    .run();
}
