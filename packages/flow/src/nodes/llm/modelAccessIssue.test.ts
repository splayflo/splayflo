import { expect, test } from "bun:test";
import {
  REPLACE_MODEL,
  REPLACE_OPERATION,
  replaceCatalog,
} from "@/nodes/replace/fixtures";
import type { ModelCatalogState } from "@/stores/modelCatalog";
import { modelAccessIssue } from "./modelAccessIssue";

test("one unavailable edit blocks that operation, not a sibling or a different live modality", () => {
  const models = replaceCatalog();
  const summary = models
    .find((row) => row.id === REPLACE_MODEL)
    ?.operationSummaries?.find((row) => row.operationId === REPLACE_OPERATION);
  if (!summary) {
    throw new Error("Missing edit fixture");
  }
  const access = {
    owner: false,
    live: ["image"],
    status: {},
  } satisfies NonNullable<ModelCatalogState["access"]>;
  const catalog = {
    access,
    models,
    hosts: [],
    isLoading: false,
    isStale: true,
  };
  const edit = () =>
    modelAccessIssue(catalog, "image", REPLACE_MODEL, REPLACE_OPERATION);
  expect(edit()).toBeUndefined();
  expect(modelAccessIssue(catalog, "text", "offline")).toContain("verified");
  catalog.isLoading = true;
  expect(modelAccessIssue(catalog, "text", "offline")).toContain("Checking");
  expect(modelAccessIssue(catalog, "image", "lost")).toContain(
    "no longer listed"
  );
  summary.availability = { state: "unavailable", reason: "host-unconfigured" };
  expect(edit()).toContain("Ask the owner");
  expect(modelAccessIssue(catalog, "image", REPLACE_MODEL)).toBeUndefined();
  summary.availability = { state: "unavailable", reason: "person-denied" };
  expect(edit()).toContain("permission");
  summary.availability = { state: "unavailable", reason: "route-unavailable" };
  expect(edit()).toContain("try again later");
  const owner = { ...catalog, access: { ...access, owner: true } };
  summary.availability = { state: "unavailable", reason: "host-unconfigured" };
  expect(
    modelAccessIssue(owner, "image", REPLACE_MODEL, REPLACE_OPERATION)
  ).toContain("Set up fal");
  summary.availability = { state: "unavailable", reason: "person-denied" };
  expect(
    modelAccessIssue(owner, "image", REPLACE_MODEL, REPLACE_OPERATION)
  ).toContain("spending grant");
});

test("a live request gets a setup explanation for every type of generation without losing saved models", () => {
  const catalog: ModelCatalogState = {
    access: {
      owner: true,
      live: ["text", "image", "video", "audio", "model"],
      status: {},
      liveUnavailable: true,
    },
    models: replaceCatalog(),
    hosts: [],
    isLoading: false,
    isStale: false,
  };
  for (const output of catalog.access?.live ?? []) {
    expect(modelAccessIssue(catalog, output, REPLACE_MODEL)).toContain(
      "No AI provider"
    );
  }
  expect(modelAccessIssue(catalog, "image", "")).toContain("set up a provider");
  expect(
    modelAccessIssue(
      {
        ...catalog,
        access: {
          owner: false,
          live: ["text"],
          liveUnavailable: true,
          status: {},
        },
      },
      "text",
      "saved"
    )
  ).toContain("ask the owner");
  expect(modelAccessIssue(catalog, "image", "saved")).toContain(
    "No AI provider"
  );
});
