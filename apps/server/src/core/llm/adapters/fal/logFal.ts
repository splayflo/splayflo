import { serverLogger } from "@/core/logger";
import type { FalLog } from "./types";

export const logFal: FalLog = (entry) => {
  serverLogger.log(entry.level, entry, `fal ${entry.message}`, {
    ...entry.context,
    status: entry.status,
    durationMs: Number(process.hrtime.bigint() - entry.startedAt) / 1_000_000,
  });
};
