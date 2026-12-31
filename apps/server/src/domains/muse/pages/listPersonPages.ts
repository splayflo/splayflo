import { eq } from "drizzle-orm";
import { publishedPages } from "@/core/db/schema";
import type { AppDatabase } from "@/core/db/types";
import type { PublishedPage } from "./types";

/** Every page the person owns, in id order. */
export function listPersonPages(
  db: AppDatabase,
  personId: string
): PublishedPage[] {
  return db
    .select()
    .from(publishedPages)
    .where(eq(publishedPages.personId, personId))
    .orderBy(publishedPages.id)
    .all();
}
