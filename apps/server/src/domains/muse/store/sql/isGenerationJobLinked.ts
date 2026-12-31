import type { Database } from "bun:sqlite";

/** Legacy-only stores (before generation migrations) have no linked jobs. */
export function isGenerationJobLinked(
  sqlite: Database,
  jobId: string
): boolean {
  return Boolean(
    sqlite
      .query(
        "SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'muse_generation_runs'"
      )
      .get() &&
      sqlite
        .query("SELECT 1 FROM muse_generation_runs WHERE runId = ?")
        .get(jobId)
  );
}

/** The node-specific delivery policy is written only at trusted admission. */
export function hasSegmentImageRecipe(
  sqlite: Database,
  jobId: string
): boolean {
  return (
    isGenerationJobLinked(sqlite, jobId) &&
    Boolean(
      sqlite
        .query(
          "SELECT 1 FROM muse_generation_runs WHERE runId = ? AND CASE WHEN json_valid(recipe) THEN json_type(recipe, '$.segmentImage') = 'true' ELSE 0 END"
        )
        .get(jobId)
    )
  );
}
