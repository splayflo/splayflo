import * as Y from "yjs";
import { byMade } from "./byMade";
import {
  CANVAS_EDGES,
  CANVAS_NODES,
  HISTORY_FIELDS,
  HISTORY_VERSION_CAPS,
  HISTORY_VERSIONS,
  NUMBER_CONFIRMED_KEY,
  RESTORE_KEPT_DATA_KEYS,
} from "./constants";
import { isRecord } from "./isRecord";
import { isSameJson } from "./isSameJson";
import { readHistoryDoc } from "./readHistoryDoc";
import type { HistoryDocKind, SyncHistoryVersion } from "./types";
import { versionMapOf } from "./versionMapOf";
import { withVersionSuffix } from "./withVersionSuffix";
import { writeHistoryDoc } from "./writeHistoryDoc";

/** An element's data map, in 3.2's layout (flow's `DATA_KEY`). */
const DATA_KEY = "data";

/**
 * Where a map sits in a canvas document: `nodes` or `edges` itself, one of
 * their elements, an element's `data` map, or anything deeper.
 */
type MapLevel = "root" | "element" | "data" | "inner";

/** The level of a map set or reconciled under `key` in a map at `level`. */
function childLevel(level: MapLevel, key: string): MapLevel {
  if (level === "root") {
    return "element";
  }
  return level === "element" && key === DATA_KEY ? "data" : "inner";
}

/** Deletes kept keys after insertion, when a cloned Y.Map can be read. */
function stripKeptKeys(element: Y.Map<unknown>, key: string): void {
  const data: unknown = element.get(key);
  if (data instanceof Y.Map) {
    for (const kept of RESTORE_KEPT_DATA_KEYS) {
      data.delete(kept);
    }
  } else if (
    isRecord(data) &&
    !(data instanceof Y.AbstractType) &&
    Object.hasOwn(data, "generation")
  ) {
    const { generation: _generation, ...saved } = data;
    element.set(key, saved);
  }
}

/** A Yjs type is cloned, since a type lives in one document; a plain value is set as it is. */
function copyOf(value: unknown): unknown {
  return value instanceof Y.AbstractType ? value.clone() : value;
}

/** Sets the saved value, then strips the kept keys from a data map it inserted into a canvas element. */
function setSaved(
  target: Y.Map<unknown>,
  key: string,
  value: unknown,
  level: MapLevel
): void {
  const inserted = target.set(key, copyOf(value));
  if (level === "root" && inserted instanceof Y.Map) {
    stripKeptKeys(inserted, DATA_KEY);
  } else if (childLevel(level, key) === "data") {
    stripKeptKeys(target, key);
  }
}

/** Rewrites a prompt's children in place, so an open editor stays bound to it. */
function rewriteFragment(target: Y.XmlFragment, saved: Y.XmlFragment): void {
  const clones = saved
    .toArray()
    .filter(
      (child): child is Y.XmlElement | Y.XmlText =>
        child instanceof Y.XmlElement || child instanceof Y.XmlText
    )
    .map((child) => child.clone());
  target.delete(0, target.length);
  target.insert(0, clones);
}

/** One key both maps hold: written only where the target differs from the saved value. */
function reconcileValue(
  target: Y.Map<unknown>,
  key: string,
  current: unknown,
  saved: unknown,
  level: MapLevel
): void {
  const currentIsType = current instanceof Y.AbstractType;
  const savedIsType = saved instanceof Y.AbstractType;
  if (!(currentIsType || savedIsType)) {
    if (!isSameJson(current, saved)) {
      setSaved(target, key, saved, level);
    }
    return;
  }
  if (
    !(currentIsType && savedIsType) ||
    current.constructor !== saved.constructor
  ) {
    setSaved(target, key, saved, level);
    return;
  }
  if (current instanceof Y.Map && saved instanceof Y.Map) {
    reconcileMap(current, saved, childLevel(level, key));
    return;
  }
  if (isSameJson(current.toJSON(), saved.toJSON())) {
    return;
  }
  if (current.constructor === Y.XmlFragment && saved instanceof Y.XmlFragment) {
    rewriteFragment(current, saved);
    return;
  }
  setSaved(target, key, saved, level);
}

/**
 * Makes `target` read as `saved`, key by key: a key the saved map lacks is
 * deleted, one the target lacks is set to a copy, one both hold is
 * reconciled. An element's data map skips the kept keys on both sides.
 */
function reconcileMap(
  target: Y.Map<unknown>,
  saved: Pick<Y.Map<unknown>, "has" | "entries">,
  level: MapLevel
): void {
  let keptData = false;
  if (level === "element" && saved instanceof Y.Map) {
    const liveData: unknown = target.get(DATA_KEY);
    const savedData: unknown = saved.get(DATA_KEY);
    if (
      liveData instanceof Y.Map &&
      liveData.has("generation") &&
      !(savedData instanceof Y.Map)
    ) {
      const fields =
        isRecord(savedData) && !(savedData instanceof Y.AbstractType)
          ? Object.entries(savedData)
          : [];
      reconcileMap(liveData, new Map<string, unknown>(fields), "data");
      keptData = true;
    }
  }
  const skips = (key: string) =>
    (level === "data" && RESTORE_KEPT_DATA_KEYS.has(key)) ||
    (keptData && key === DATA_KEY);
  for (const key of [...target.keys()]) {
    if (!(skips(key) || saved.has(key))) {
      target.delete(key);
    }
  }
  for (const [key, value] of saved.entries()) {
    if (skips(key)) {
      continue;
    }
    if (target.has(key)) {
      reconcileValue(target, key, target.get(key), value, level);
    } else {
      setSaved(target, key, value, level);
    }
  }
}

/** Sets a plain field only when it differs. */
function setField(fields: Y.Map<unknown>, key: string, value: unknown): void {
  if (!isSameJson(fields.get(key), value)) {
    fields.set(key, value);
  }
}

/** When a version was made: `startedAt` for an LLM version, `createdAt` otherwise (`readHistoryDoc` has checked it is a number). */
function madeAtOf(version: SyncHistoryVersion, kind: HistoryDocKind): number {
  const madeAt = kind === "llm" ? version.startedAt : version.createdAt;
  return typeof madeAt === "number" ? madeAt : 0;
}

/** Whether the saved document's map of this version holds the server's confirmation. */
function isConfirmed(saved: Y.Doc, id: string): boolean {
  const map = saved.getMap<unknown>(HISTORY_VERSIONS).get(id);
  return map instanceof Y.Map && map.get(NUMBER_CONFIRMED_KEY) === true;
}

/** The version with its new number, an LLM version's media file renamed to match. */
function renumbered(
  version: SyncHistoryVersion,
  number: number,
  kind: HistoryDocKind
): SyncHistoryVersion {
  const media = version.media;
  if (
    kind === "llm" &&
    isRecord(media) &&
    typeof media.name === "string" &&
    number !== version.number
  ) {
    return {
      ...version,
      number,
      media: { ...media, name: withVersionSuffix(media.name, number) },
    };
  }
  return { ...version, number };
}

/**
 * Adds the saved versions the target lacks while it holds fewer than its
 * kind's cap, numbered so the history writer renumbers nothing, and writes
 * the plain fields (versions spec §5).
 */
function reconcileHistory(
  target: Y.Doc,
  saved: Y.Doc,
  kind: HistoryDocKind,
  now: number
): void {
  const held = readHistoryDoc(target, kind);
  const savedRecord = readHistoryDoc(saved, kind);
  const versions = target.getMap<unknown>(HISTORY_VERSIONS);
  const cap = HISTORY_VERSION_CAPS[kind];
  const room =
    cap === null
      ? Number.POSITIVE_INFINITY
      : Math.max(0, cap - held.versions.length);
  const added = savedRecord.versions
    .filter((version) => !versions.has(version.id))
    .map((version) => ({ version, confirmed: isConfirmed(saved, version.id) }))
    .sort(
      (a, b) =>
        Number(b.confirmed) - Number(a.confirmed) ||
        b.version.number - a.version.number
    )
    .slice(0, room);
  const used = new Set(held.versions.map((version) => version.number));
  const keepers = new Set(
    added
      .filter(
        ({ version, confirmed }) => confirmed && !used.has(version.number)
      )
      .map(({ version }) => version.id)
  );
  for (const { version } of added) {
    if (keepers.has(version.id)) {
      used.add(version.number);
      versions.set(version.id, versionMapOf(version));
    }
  }
  let next = Math.max(
    held.nextVersionNumber,
    [...used].reduce((most, number) => Math.max(most, number), 0) + 1
  );
  // The others take the next numbers in made order, as the numbering rule
  // gives displaced versions theirs (resolveVersionNumbers).
  const others = added
    .filter(({ version }) => !keepers.has(version.id))
    .map(({ version }) => ({
      version,
      id: version.id,
      madeAt: madeAtOf(version, kind),
    }))
    .sort(byMade);
  for (const { version } of others) {
    while (used.has(next)) {
      next += 1;
    }
    used.add(next);
    versions.set(version.id, versionMapOf(renumbered(version, next, kind)));
    next += 1;
  }
  const fields = target.getMap<unknown>(HISTORY_FIELDS);
  const selected = savedRecord.selectedVersionId;
  if (selected === null || versions.has(selected)) {
    setField(fields, "selectedVersionId", selected);
  }
  setField(
    fields,
    "nextVersionNumber",
    Math.max(next, held.nextVersionNumber, savedRecord.nextVersionNumber)
  );
  setField(fields, "updatedAt", now);
  setField(fields, "schemaVersion", savedRecord.schemaVersion);
  setField(fields, "canvasId", savedRecord.canvasId);
  setField(fields, "nodeId", savedRecord.nodeId);
}

/**
 * Makes a live document read as a saved one, changing only what differs, so
 * cards, prompts and versions that already match keep their Yjs identity
 * (versions spec §5). A canvas's `nodes` and `edges` are reconciled key by
 * key, each element's data keeping the target's `RESTORE_KEPT_DATA_KEYS`
 * (a card brought back holds none); the `canvas` map is never written. A
 * history keeps every version it holds and gains the saved ones it lacks up
 * to its cap; an emptied one takes the saved record whole. Writes into
 * `target` only, inside the caller's transaction (the core's server write).
 */
export function writeRestore(
  target: Y.Doc,
  saved: Y.Doc,
  kind: "canvas" | HistoryDocKind,
  now: number
): void {
  if (kind === "canvas") {
    for (const name of [CANVAS_NODES, CANVAS_EDGES]) {
      reconcileMap(target.getMap(name), saved.getMap(name), "root");
    }
    return;
  }
  if (target.getMap(HISTORY_FIELDS).size === 0) {
    writeHistoryDoc(target, readHistoryDoc(saved, kind));
    return;
  }
  reconcileHistory(target, saved, kind, now);
}
