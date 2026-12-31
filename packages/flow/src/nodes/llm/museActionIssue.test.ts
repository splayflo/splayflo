import { expect, test } from "bun:test";
import { REPLACE_MODEL, replaceCatalog } from "@/nodes/replace/fixtures";
import type { ModelCatalogState } from "@/stores/modelCatalog";
import { museActionIssue } from "./museActionIssue";

test("off and invalid settings override stale action flags without blocking another action", () => {
  const catalog: ModelCatalogState = {
    models: replaceCatalog(),
    hosts: [],
    isLoading: false,
    isStale: false,
    access: {
      live: ["image", "text"],
      owner: true,
      status: {
        nameText: "invalid",
        nameImage: "off",
        replace: "configured",
        findObjects: "off",
      },
    },
  };
  expect(museActionIssue(catalog, "nameText")).toContain(
    "MUSE_NAME_TEXT_MODEL"
  );
  expect(museActionIssue(catalog, "nameImage")).toContain(
    "Image naming is turned off"
  );
  expect(museActionIssue(catalog, "findObjects")).toContain(
    "MUSE_FIND_OBJECTS_MODEL"
  );
  expect(museActionIssue(catalog, "replace", REPLACE_MODEL)).toBeUndefined();
  expect(museActionIssue(catalog, "replace", "unlisted")).toContain(
    "Choose another model"
  );
  expect(museActionIssue(catalog, "replace")).toBeUndefined();
  expect(
    museActionIssue(
      {
        ...catalog,
        access: { owner: false, live: ["text"], status: { nameText: "off" } },
      },
      "nameText"
    )
  ).toContain("Ask the owner");
  expect(
    museActionIssue(
      { ...catalog, access: { owner: false, live: ["text"], status: {} } },
      "replace"
    )
  ).toContain("Refresh");
  expect(museActionIssue({ ...catalog, models: [] }, "replace")).toContain(
    "compatible model"
  );
});
