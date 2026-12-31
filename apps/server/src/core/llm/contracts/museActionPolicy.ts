import type {
  HostId,
  ModelSummary,
  OperationSummary,
  RoutingOperation,
} from "@splayflo/models";
import { REVIEWED_CONTRACTS } from "@splayflo/models";
import { KIE_NANO_BANANA_21_CONTRACT } from "@splayflo/models/contracts/models/kie/nanoBanana21";
import { projectApprovedRecord } from "@splayflo/models/contracts/projectApprovedRecord";
import {
  type MuseAction,
  supportsMuseAction,
} from "@splayflo/models/contracts/routing/supportsMuseAction";
import type { RoutingRegistry } from "@splayflo/models/contracts/types";
import { NAME_MODELS_BY_HOST } from "@/core/llm/nameNode/constants";
import { creationProviderId } from "@/core/llm/provider";
import { prefersKieMedia } from "./museInitialModel";

type Selection =
  | { status: "off" | "invalid" }
  | { status: "configured"; operation: RoutingOperation };

/** Synchronous editor defaults for creation only. Admission always uses the verified registry. */
export function replaceDefault() {
  const choice = selectAction(
    {
      lookupApprovedModel(modelRef) {
        const row = REVIEWED_CONTRACTS.find(
          (record) => record.modelRef === modelRef
        );
        return row && projectApprovedRecord(row);
      },
    },
    "replace"
  );
  return choice.status === "configured" ? choice.operation.modelRef : "";
}

/** Match a single exact hosted identity. An explicit but invalid value never falls back. */
export function selectAction(
  registry: RoutingRegistry,
  action: MuseAction,
  host?: HostId
): Selection {
  const naming = host && NAME_MODELS_BY_HOST[host];
  const kieOnly = creationProviderId() === "kie";
  const modelRef = {
    nameText:
      process.env.MUSE_NAME_TEXT_MODEL ?? (kieOnly ? "off" : naming?.text),
    nameImage:
      process.env.MUSE_NAME_IMAGE_MODEL ?? (kieOnly ? "off" : naming?.image),
    findObjects:
      process.env.MUSE_FIND_OBJECTS_MODEL ??
      (kieOnly ? "off" : "vercel:openai/gpt-6-luna"),
    replace:
      process.env.MUSE_REPLACE_MODEL ??
      (prefersKieMedia()
        ? KIE_NANO_BANANA_21_CONTRACT.modelRef
        : "fal:openai/gpt-image-2.6/flare"),
  }[action];
  if (modelRef === "off") {
    return { status: "off" };
  }
  if (!modelRef) {
    return { status: "invalid" };
  }
  // Requesting 24 tokens alone cannot bound reasoning or measured usage.
  if (
    (action === "nameText" || action === "nameImage") &&
    !Object.values(NAME_MODELS_BY_HOST).some(
      (row) => row?.[action === "nameText" ? "text" : "image"] === modelRef
    )
  ) {
    return { status: "invalid" };
  }
  const operation = registry
    .lookupApprovedModel(modelRef)
    ?.operations.find((op) => supportsMuseAction(op, action));
  return operation
    ? { status: "configured", operation }
    : { status: "invalid" };
}

/** A chosen editor is a default for new cards, never a rewrite of a saved choice. */
export function museActionCatalog(registry: RoutingRegistry, host: HostId) {
  const nameText = selectAction(registry, "nameText", host);
  const nameImage = selectAction(registry, "nameImage", host);
  const findObjects = selectAction(registry, "findObjects");
  const replace = selectAction(registry, "replace");
  return {
    status: {
      nameText: nameText.status,
      nameImage: nameImage.status,
      findObjects: findObjects.status,
      replace: replace.status,
    },
    annotate(model: ModelSummary): ModelSummary {
      return {
        ...model,
        operationSummaries: model.operationSummaries?.map((summary) => {
          const selected = (choice: Selection) =>
            choice.status === "configured" &&
            choice.operation.modelRef === model.id &&
            choice.operation.operationId === summary.operationId;
          const museActions: NonNullable<OperationSummary["museActions"]> = {};
          if (selected(nameText)) {
            museActions.nameText = true;
          }
          if (selected(nameImage)) {
            museActions.nameImage = true;
          }
          if (selected(findObjects)) {
            museActions.findObjects = true;
          }
          if (
            replace.status === "configured" &&
            model.operationProjection?.operations.some(
              (op) =>
                op.operationId === summary.operationId &&
                supportsMuseAction(op, "replace")
            )
          ) {
            museActions.replace = selected(replace) ? "default" : "eligible";
          }
          return Object.keys(museActions).length
            ? { ...summary, museActions }
            : summary;
        }),
      };
    },
  };
}
