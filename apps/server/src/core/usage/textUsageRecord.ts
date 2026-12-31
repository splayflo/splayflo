import type { Person } from "@/core/auth/types";
import type { ProviderId } from "@/core/llm/provider";
import type { HostCost, TokenUsage } from "@/core/llm/types";
import { appFromOrigin } from "./appFromOrigin";
import type { UsageApp, UsageRecordInput } from "./types";

/**
 * The record for one text call that reached a host or the mock, written
 * when the host's call ends. A mock call costs 0; anything else costs what
 * the host reported, or is unknown.
 */
export function textUsageRecord(args: {
  person: Person;
  origin: string | null;
  standaloneOrigin?: string;
  app?: UsageApp;
  kind: "text" | "stream" | "name";
  model: string;
  host: ProviderId;
  status: "ok" | "failed" | "cancelled";
  usage?: TokenUsage;
  cost?: HostCost;
  startedAt: number;
  endedAt: number;
}): UsageRecordInput {
  const mock = args.host === "mock";
  return {
    personId: args.person.id,
    app: args.app ?? appFromOrigin(args.origin, args.standaloneOrigin),
    kind: args.kind,
    model: args.model,
    host: args.host,
    mock,
    status: args.status,
    inputTokens: args.usage?.inputTokens ?? null,
    outputTokens: args.usage?.outputTokens ?? null,
    totalTokens: args.usage?.totalTokens ?? null,
    costUsd: mock ? 0 : (args.cost?.costUsd ?? null),
    hostRequestId: args.cost?.hostRequestId ?? null,
    jobId: null,
    durationMs: args.endedAt - args.startedAt,
    createdAt: args.startedAt,
  };
}
