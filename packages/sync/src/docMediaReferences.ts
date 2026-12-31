import type * as Y from "yjs";
import { collectMediaReferences } from "./collectMediaReferences";
import {
  HISTORY_FIELDS,
  HISTORY_GENERATION_AUTHORITY,
  HISTORY_RETAINED_MEDIA,
  HISTORY_VERSIONS,
} from "./constants";
import { docJson } from "./docJson";
import { findAssetIdShapes } from "./findAssetIdShapes";
import {
  HISTORY_AUDIO_TAKE_KEY_PREFIX,
  readAttachedAudioTakes,
} from "./generationAudioTakes";
import { isRecord } from "./isRecord";
import { readRetainedHistoryMedia } from "./readRetainedHistoryMedia";

/** Lossy on purpose: pending bytes are not text, but the hex ids in them survive. */
const lossy = new TextDecoder("utf-8");

/**
 * Every asset id a document refers to: what `collectMediaReferences` finds in
 * `docJson(doc)`, plus every asset-id shape in the parts Yjs holds pending
 * (an update whose dependency has not arrived), which `toJSON()` cannot see.
 * A pending part is content too: a cleanup that skipped it would delete a
 * file a device is still sending the canvas for.
 */
export function docMediaReferences(doc: Y.Doc): Set<string> {
  const {
    [HISTORY_RETAINED_MEDIA]: _,
    [HISTORY_GENERATION_AUTHORITY]: _authority,
    ...json
  } = docJson(doc);
  const references = collectMediaReferences(json);
  const versions = json[HISTORY_VERSIONS];
  const history = json[HISTORY_FIELDS];
  if (
    isRecord(versions) &&
    isRecord(history) &&
    doc.share.has(HISTORY_GENERATION_AUTHORITY)
  ) {
    const authority = doc.getMap(HISTORY_GENERATION_AUTHORITY);
    for (const [id, version] of Object.entries(versions)) {
      if (!isRecord(version)) {
        continue;
      }
      const takeSet = readAttachedAudioTakes(
        authority.get(`${HISTORY_AUDIO_TAKE_KEY_PREFIX}${id}`),
        { ...version, id },
        history.canvasId,
        history.nodeId
      );
      for (const hash of collectMediaReferences(takeSet)) {
        references.add(hash);
      }
    }
  }
  if (isRecord(versions) && doc.share.has(HISTORY_RETAINED_MEDIA)) {
    const retainedMedia = doc.getMap(HISTORY_RETAINED_MEDIA);
    for (const [versionId, version] of Object.entries(versions)) {
      const attachment = retainedMedia.get(versionId);
      for (const hash of readRetainedHistoryMedia(
        attachment,
        isRecord(version) ? version.media : undefined
      )) {
        references.add(hash);
      }
    }
  }
  const pending = [doc.store.pendingStructs?.update, doc.store.pendingDs];
  for (const bytes of pending) {
    if (bytes === undefined || bytes === null) {
      continue;
    }
    for (const assetId of findAssetIdShapes(lossy.decode(bytes))) {
      references.add(assetId);
    }
  }
  return references;
}
