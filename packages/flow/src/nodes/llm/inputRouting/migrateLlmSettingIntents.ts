import type { Node } from "@xyflow/react";
import { getNodeKind } from "@/utils/getNodeKind";
import { migrateSettingIntent } from "./migrateSettingIntent";

export function migrateLlmSettingIntents(nodes: readonly Node[]): {
  nodes: Node[];
  changed: boolean;
} {
  let changed = false;
  const migrated = nodes.map((node) => {
    const kind = getNodeKind(node);
    if (
      (kind !== "llmText" &&
        kind !== "llmImage" &&
        kind !== "llmVideo" &&
        kind !== "llmAudio") ||
      node.data.settingIntent !== undefined
    ) {
      return node;
    }
    changed = true;
    return {
      ...node,
      data: {
        ...node.data,
        settingIntent: migrateSettingIntent(node.data.settings),
      },
    };
  });
  return { nodes: migrated, changed };
}
