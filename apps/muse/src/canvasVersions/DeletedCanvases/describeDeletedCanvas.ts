import type { DeletedCanvasEntry, SyncDeviceLabel } from "@splayflo/sync";
import { VERSION_PHRASES } from "@/canvasVersions/constants";
import {
  DELETED_ON_MANY_AFTER,
  DELETED_ON_MANY_BEFORE,
  DELETED_WHILE_MANY_AFTER,
  DELETED_WHILE_MANY_BEFORE,
  SUBJECTS_JOIN,
  SUBJECTS_LAST_JOIN,
  UNTITLED_CANVAS,
} from "./constants";

/** "the iPad and the iPhone", "the iPad, the iPhone and another device". */
function joinSubjects(labels: SyncDeviceLabel[]): string {
  const subjects = labels.map((label) => VERSION_PHRASES[label].subject);
  const last = subjects.pop() ?? "";
  return `${subjects.join(SUBJECTS_JOIN)}${SUBJECTS_LAST_JOIN}${last}`;
}

function elsewhereLine(labels: SyncDeviceLabel[]): string {
  const [only] = labels;
  if (labels.length === 1 && only !== undefined) {
    return VERSION_PHRASES[only].deletedWhileOffline;
  }
  return `${DELETED_WHILE_MANY_BEFORE}${joinSubjects(labels)}${DELETED_WHILE_MANY_AFTER}`;
}

function deviceLine(labels: SyncDeviceLabel[]): string {
  const [only] = labels;
  if (labels.length === 1 && only !== undefined) {
    return VERSION_PHRASES[only].deletedOn;
  }
  return `${DELETED_ON_MANY_BEFORE}${joinSubjects(labels)}${DELETED_ON_MANY_AFTER}`;
}

/**
 * A deleted canvas as the drawer shows it (versions spec §8, "The drawer";
 * settlement 12): its name ("Untitled canvas" when none of its versions holds
 * one) and one line per kind among its listed versions, `elsewhere` first,
 * then `device`, each naming every label once, in the order the versions
 * list them. A `deletedBy` of null reads as `elsewhere`.
 */
export function describeDeletedCanvas(canvas: DeletedCanvasEntry): {
  name: string;
  lines: string[];
} {
  const elsewhere: SyncDeviceLabel[] = [];
  const device: SyncDeviceLabel[] = [];
  for (const version of canvas.versions) {
    const labels = version.deletedBy === "device" ? device : elsewhere;
    if (!labels.includes(version.device)) {
      labels.push(version.device);
    }
  }
  const lines: string[] = [];
  if (elsewhere.length > 0) {
    lines.push(elsewhereLine(elsewhere));
  }
  if (device.length > 0) {
    lines.push(deviceLine(device));
  }
  return { name: canvas.name ?? UNTITLED_CANVAS, lines };
}
