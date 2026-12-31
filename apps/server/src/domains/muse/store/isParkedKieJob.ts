import { KIE_STATUS_UNAVAILABLE } from "./constants";
import type { VideoJobRow } from "./types";

export function isParkedKieJob(row: VideoJobRow): boolean {
  return (
    row.provider === "kie" &&
    row.status === "result_unknown" &&
    row.error === KIE_STATUS_UNAVAILABLE &&
    row.upstreamJobId !== null
  );
}
