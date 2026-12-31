import type { FlowTextEditorHistoryRecord } from "@/textEditorHistory/types";
import type { CollectionItem } from "./types";

/** Projects a text-editor history into collection items, newest first. */
export function textEditorHistoryCollectionItems(
  record: FlowTextEditorHistoryRecord | null | undefined,
  datatype: string
): CollectionItem[] {
  if (!record) {
    return [];
  }
  const items: CollectionItem[] = [];
  for (const version of record.versions) {
    if (version.markdown === "") {
      continue;
    }
    items.push({
      versionId: version.id,
      index: 0,
      datatype,
      payload: version.markdown,
      createdAt: version.createdAt,
      versionNumber: version.number,
      ...(version.id === record.selectedVersionId ? { selected: true } : {}),
    });
  }
  return items;
}
