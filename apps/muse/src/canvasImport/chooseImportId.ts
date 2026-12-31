import type {
  ChooseImportIdDeps,
  ImportIdChoice,
  ImportReplaceOffer,
} from "./types";

/**
 * Whether the server holds the export's id: an id the server cannot be asked
 * about (offline, no `open` yet, a stopped client, a `lost` aborting the
 * probe) answers `unknown`, and the list alone decides (sync spec §12; the
 * part E notes on `probeCanvas`).
 */
async function heldOnServer(
  deps: ChooseImportIdDeps
): Promise<"absent" | "present" | "deleted" | "unknown"> {
  try {
    return await deps.storage.sync.probeCanvas(deps.canvasId);
  } catch {
    return "unknown";
  }
}

/**
 * The id an import adopts under (sync spec row 16, §12 Import step 3): the
 * export's own id when the account's list lacks it and the server answers
 * `absent` (or cannot be asked); a copy, without asking, for an id the
 * server or this device deleted; otherwise Replace's refusals
 * (`canvases.replaceRefusal`) are run first, so a Replace that cannot happen
 * is never offered and nothing is canceled for it, and the person is asked
 * "Replace it" or "Import a copy": only the copy while the canvas is open in
 * another tab or this device's copy of it cannot be read. A canvas not
 * current, or a last change not saved, stops the import; asked while a
 * sign-out keeps the tab inert, the refusals reject with `TabInertError`.
 */
export async function chooseImportId(
  deps: ChooseImportIdDeps
): Promise<ImportIdChoice> {
  const copy = (deleted: boolean): ImportIdChoice => ({
    kind: "copy",
    canvasId: deps.newCanvasId(),
    deleted,
  });
  if (!deps.listed) {
    const held = await heldOnServer(deps);
    if (held === "deleted") {
      return copy(true);
    }
    if (held !== "present") {
      return { kind: "keep" };
    }
  }
  const refusal = await deps.storage.canvases.replaceRefusal(deps.canvasId);
  let offer: ImportReplaceOffer;
  switch (refusal) {
    case "deleted":
      return copy(true);
    case "not-current":
    case "unsaved":
    case "generation-active":
      return { kind: "stopped", reason: refusal };
    case "open-elsewhere":
    case "unreadable":
    case "shared":
    case "baseline-mismatch":
    case "replacement-pending":
      offer = { replace: false, why: refusal };
      break;
    case "replacement-completed":
    case "replacement-invalid":
    case "replacement-too-large":
      return { kind: "stopped", reason: refusal };
    case null:
      offer = { replace: true };
      break;
    default: {
      const _exhaustive: never = refusal;
      throw new Error(`Unhandled refusal: ${JSON.stringify(_exhaustive)}`);
    }
  }
  const answer = await deps.replaceOrCopy(offer);
  if (answer === null) {
    return { kind: "dropped" };
  }
  return answer === "replace" && offer.replace
    ? { kind: "replace" }
    : copy(false);
}
