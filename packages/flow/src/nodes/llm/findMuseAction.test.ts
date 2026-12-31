import { expect, test } from "bun:test";
import { approvedFallbackModels } from "@splayflo/models";
import { REPLACE_MODEL, replaceCatalog } from "@/nodes/replace/fixtures";
import { findMuseAction } from "./findMuseAction";

test("only an unambiguous default can select a route, and the selection must fit the declared operation", () => {
  const alternate = "kie:minimax-h3-image";
  const models = replaceCatalog(alternate);
  expect(findMuseAction(models, "replace")?.operation.modelRef).toBe(alternate);
  expect(
    findMuseAction(models, "replace", REPLACE_MODEL)?.operation.modelRef
  ).toBe(REPLACE_MODEL);
  expect(findMuseAction(approvedFallbackModels(), "replace")).toBeNull();
  const second = models
    .find(({ id }) => id === REPLACE_MODEL)
    ?.operationSummaries?.find((op) => op.museActions?.replace === "eligible");
  if (!second) {
    throw new Error("Missing alternate editor fixture");
  }
  second.museActions = { replace: "default" };
  expect(findMuseAction(models, "replace")).toBeNull();
  const image = models
    .find(({ id }) => id === REPLACE_MODEL)
    ?.operationSummaries?.find(
      ({ operationId }) => operationId === "image-generation"
    );
  if (!image) {
    throw new Error("Missing prompt-only operation");
  }
  second.museActions = undefined;
  image.museActions = { replace: "eligible" };
  expect(findMuseAction(models, "replace", REPLACE_MODEL)).toBeNull();
});
