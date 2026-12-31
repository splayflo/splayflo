import type { jobIntents, videoJobs } from "@/core/db/schema";

/**
 * Provider-facing job status. `queued` is strictly pre-dispatch (I3): once an
 * OpenRouter id is durable the row stays `running` even while upstream reports
 * pending, because recovery reads `queued` as "no provider call happened".
 */
export type VideoJobRow = typeof videoJobs.$inferSelect;
export type VideoJobStatus = VideoJobRow["status"];

/** Local bytes, independent of job status. */
export type ArtifactStatus = VideoJobRow["artifactStatus"];

export type JobIntentRow = typeof jobIntents.$inferSelect;
export type IntentState = JobIntentRow["state"];
