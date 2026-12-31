import type { MuseAction } from "@splayflo/models/contracts/routing/supportsMuseAction";
import type { ModelCatalogState } from "@/stores/modelCatalog";
import { findMuseAction } from "./findMuseAction";
import { modelAccessIssue } from "./modelAccessIssue";

const actions = {
  nameText: ["Text naming", "MUSE_NAME_TEXT_MODEL"],
  nameImage: ["Image naming", "MUSE_NAME_IMAGE_MODEL"],
  findObjects: ["Find objects", "MUSE_FIND_OBJECTS_MODEL"],
  replace: ["Replace", "MUSE_REPLACE_MODEL"],
} satisfies Record<MuseAction, [string, string]>;

/** An explicit selection never falls back to the installation default. */
export function museActionIssue(
  catalog: ModelCatalogState,
  action: MuseAction,
  selected?: string
): string | undefined {
  const [label, setting] = actions[action];
  const output = action === "replace" ? "image" : "text";
  const { access } = catalog;
  if (access && !access.live.includes(output)) {
    return modelAccessIssue(catalog, output, "");
  }
  const status = access?.status[action];
  const setup = access?.owner
    ? `Check ${setting} in the server setup.`
    : "Ask the owner to check the server setup.";
  if (status === "off") {
    return `${label} is turned off. ${setup}`;
  }
  if (status === "invalid") {
    return `${label} needs a compatible model. ${setup}`;
  }
  const match = findMuseAction(catalog.models, action, selected);
  if (!match) {
    if (selected) {
      return "The saved editor is no longer compatible or listed. Choose another model or refresh the model list.";
    }
    return `No compatible model for ${label}. ${setup}`;
  }
  const { modelRef, operationId } = match.operation;
  return modelAccessIssue(catalog, output, modelRef, operationId);
}
