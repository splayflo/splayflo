import { selectedLlmHistoryVersion } from "@/llmHistory/selectedLlmHistoryVersion";
import type { FlowLlmHistoryRecord } from "@/llmHistory/types";
import { readChatPromptOutput } from "@/nodes/chat/readChatPromptOutput";
import { getSourceLabel } from "@/nodes/getSourceLabel/getSourceLabel";
import type { FlowRunResult } from "@/stores/flowRuns";
import type { TextImportCandidate } from "@/textEditorHistory/types";
import { isRecord } from "@/utils/isRecord";
import type {
  ResolveTextImportCandidateFn,
  TextEditorImportSourceNode,
} from "./types";

type ResolverArgs = {
  sourceNode: TextEditorImportSourceNode | undefined;
  sourceHandle: string | null;
  runs: Record<string, FlowRunResult>;
  llmHistory: FlowLlmHistoryRecord | null;
};

/**
 * Domain branch: given the wired source (already null-checked), produce the
 * import candidate for its `sourceHandle`, or null when not importable.
 */
export type TextImportBranch = (
  args: ResolverArgs & { sourceNode: TextEditorImportSourceNode }
) => TextImportCandidate | null;

/**
 * Shared LLM-out / markdown-value skeleton for text-import resolvers. Apps
 * supply their handle ids, extra `data.value` out-handles (e.g. merge-out),
 * an optional revision-key derivation for editor markdown (default: raw text),
 * and their domain branches.
 */
export function createTextImportCandidateResolver(config: {
  llmOutHandle: string;
  textEditorOutHandle: string;
  /** Extra out-handles that publish markdown on `data.value`, same as textEditor-out. */
  valueOutHandles?: readonly string[];
  textRevisionKey?: (markdown: string) => string;
  isLlmTextSource?: (sourceNode: TextEditorImportSourceNode) => boolean;
  extraBranches?: Record<string, TextImportBranch>;
}): ResolveTextImportCandidateFn {
  const textRevisionKey =
    config.textRevisionKey ?? ((markdown: string) => markdown);
  const valueOutHandles = new Set([
    config.textEditorOutHandle,
    ...(config.valueOutHandles ?? []),
  ]);

  return ({ sourceNode, sourceHandle, runs, llmHistory }) => {
    if (!sourceNode || sourceHandle === null) {
      return null;
    }

    const prompt = readChatPromptOutput(sourceNode.data, sourceHandle);
    if (prompt) {
      return {
        markdown: prompt.body,
        revisionKey: prompt.messageId,
        sourceLabel: getSourceLabel(sourceNode, sourceHandle),
      };
    }

    if (sourceHandle === config.llmOutHandle) {
      if (config.isLlmTextSource && !config.isLlmTextSource(sourceNode)) {
        return null;
      }
      if (!llmHistory) {
        return null;
      }
      const selected = selectedLlmHistoryVersion(llmHistory);
      if (!selected || selected.text.trim().length === 0) {
        return null;
      }
      return {
        markdown: selected.text,
        revisionKey: selected.id,
        sourceLabel: getSourceLabel(sourceNode),
      };
    }

    if (valueOutHandles.has(sourceHandle)) {
      if (!isRecord(sourceNode.data)) {
        return null;
      }
      const value = sourceNode.data.value;
      if (typeof value !== "string" || value.trim().length === 0) {
        return null;
      }
      return {
        markdown: value,
        revisionKey: `${sourceNode.id}:${sourceHandle}:${textRevisionKey(value)}`,
        sourceLabel: getSourceLabel(sourceNode),
      };
    }

    const branch = config.extraBranches?.[sourceHandle];
    return branch
      ? branch({ sourceNode, sourceHandle, runs, llmHistory })
      : null;
  };
}
