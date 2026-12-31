import { moveLegacyCanvases } from "./moveLegacyCanvases";
import type { MuseLegacy, MuseLegacyDeps } from "./types";

/**
 * The first sign-in question's state for one page (sync spec §12, "The
 * routes" and "The question"), reading the storages only inside its
 * functions. `pending()` reads this browser's canvases from before sync
 * first, so a browser with none never asks the account anything; a list
 * that cannot be read holds nothing to ask about. "Not now", "Not mine" and
 * "Move" end the question for the page that pressed them; "Not mine" also
 * records it for the person, and a canvas a move left behind is recorded in
 * their `legacySkipped`, so neither is asked about at the next page load.
 */
export function createMuseLegacy(deps: MuseLegacyDeps): MuseLegacy {
  let answered = false;

  const legacyCanvases = async () => {
    const listed = await deps.legacy().canvases.list();
    return listed.kind === "present" ? listed.value : [];
  };

  return {
    pending: async () => {
      if (answered) {
        return false;
      }
      const canvases = await legacyCanvases();
      if (canvases.length === 0) {
        return false;
      }
      const { account } = deps.storage();
      if (await account.notMine()) {
        return false;
      }
      const skipped = new Set(await account.legacySkipped());
      return canvases.some(({ id }) => !skipped.has(id));
    },
    present: async () => (await legacyCanvases()).length > 0,
    notNow: () => {
      answered = true;
    },
    notMine: async () => {
      answered = true;
      await deps.storage().account.setNotMine();
    },
    move: (options) => {
      answered = true;
      return moveLegacyCanvases({
        ...options,
        legacy: deps.legacy(),
        storage: deps.storage(),
        locks: deps.locks,
        now: deps.now,
      });
    },
  };
}
