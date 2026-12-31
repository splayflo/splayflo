import { isWireRecord } from "./isWireRecord";
import type { SubmissionInput } from "./operationSubmission";

export function isSubmissionInput(value: unknown): value is SubmissionInput {
  if (
    !isWireRecord(value, [
      "kind",
      "inputKey",
      "role",
      "fileIndex",
      "time",
      "origin",
      "text",
      "group",
      "durationSeconds",
      "keyframes",
    ])
  ) {
    return false;
  }
  if (value.kind === "image" && value.role === "keyframes") {
    return (
      isWireRecord(value, ["kind", "inputKey", "role", "fileIndex", "time"]) &&
      typeof value.inputKey === "string" &&
      value.inputKey.length > 0 &&
      typeof value.fileIndex === "number" &&
      Number.isSafeInteger(value.fileIndex) &&
      value.fileIndex >= 0 &&
      typeof value.time === "number" &&
      Number.isFinite(value.time) &&
      value.time >= 0 &&
      value.time <= 1
    );
  }
  if (value.kind === "image") {
    return (
      isWireRecord(value, ["kind", "inputKey", "role", "fileIndex"]) &&
      typeof value.inputKey === "string" &&
      value.inputKey.length > 0 &&
      typeof value.role === "string" &&
      [
        "sourceImage",
        "references",
        "firstFrame",
        "lastFrame",
        "messageImages",
      ].includes(value.role) &&
      typeof value.fileIndex === "number" &&
      Number.isSafeInteger(value.fileIndex) &&
      value.fileIndex >= 0
    );
  }
  if (value.kind === "video") {
    return (
      isWireRecord(value, ["kind", "inputKey", "role", "fileIndex"]) &&
      typeof value.inputKey === "string" &&
      value.inputKey.length > 0 &&
      (value.role === "sourceVideo" || value.role === "referenceVideos") &&
      typeof value.fileIndex === "number" &&
      Number.isSafeInteger(value.fileIndex) &&
      value.fileIndex >= 0
    );
  }
  if (value.kind === "text") {
    return (
      isWireRecord(value, [
        "kind",
        "inputKey",
        "role",
        "origin",
        "text",
        "group",
      ]) &&
      typeof value.inputKey === "string" &&
      value.inputKey.length > 0 &&
      typeof value.text === "string" &&
      ((value.origin === "context" &&
        value.role === "context" &&
        value.group === undefined) ||
        (value.origin === "user" &&
          value.role === "prompt" &&
          value.group === undefined) ||
        (value.origin === "input" &&
          value.role === "prompt" &&
          isWireRecord(value.group, ["key", "rank", "label"]) &&
          typeof value.group.key === "string" &&
          value.group.key.length > 0 &&
          typeof value.group.label === "string" &&
          typeof value.group.rank === "number" &&
          Number.isSafeInteger(value.group.rank) &&
          value.group.rank > 0))
    );
  }
  return (
    value.kind === "cameraPath" &&
    isWireRecord(value, [
      "kind",
      "inputKey",
      "role",
      "durationSeconds",
      "keyframes",
    ]) &&
    typeof value.inputKey === "string" &&
    value.inputKey.length > 0 &&
    value.role === "cameraPath" &&
    typeof value.durationSeconds === "number" &&
    Number.isFinite(value.durationSeconds) &&
    Array.isArray(value.keyframes) &&
    value.keyframes.every(
      (frame: unknown) =>
        isWireRecord(frame, ["time", "azimuth", "elevation", "distance"]) &&
        [frame.time, frame.azimuth, frame.elevation, frame.distance].every(
          (n) => typeof n === "number" && Number.isFinite(n)
        )
    )
  );
}
