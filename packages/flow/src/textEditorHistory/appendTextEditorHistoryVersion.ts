import { FLOW_TEXT_EDITOR_HISTORY_LIMIT } from "./constants";
import type {
  FlowTextEditorHistoryRecord,
  FlowTextEditorVersion,
} from "./types";

export type AppendTextEditorHistoryVersionInput = Omit<
  FlowTextEditorVersion,
  "number"
> & { updatedAt: number };

export function appendTextEditorHistoryVersion(
  record: FlowTextEditorHistoryRecord,
  input: AppendTextEditorHistoryVersionInput
): { record: FlowTextEditorHistoryRecord; version: FlowTextEditorVersion } {
  const version: FlowTextEditorVersion = {
    id: input.id,
    number: record.nextVersionNumber,
    markdown: input.markdown,
    createdAt: input.createdAt,
    parentVersionId: input.parentVersionId,
    origin: input.origin,
  };
  return {
    version,
    record: {
      ...record,
      versions: [version, ...record.versions].slice(
        0,
        FLOW_TEXT_EDITOR_HISTORY_LIMIT
      ),
      selectedVersionId: version.id,
      nextVersionNumber: record.nextVersionNumber + 1,
      updatedAt: input.updatedAt,
    },
  };
}
