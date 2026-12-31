import {
  type ContractRegistry,
  formatModelRef,
  type HostId,
  parseModelRef,
  providerWithoutEndpoints,
  type ResolvedSetting,
  resolveOperation,
} from "@splayflo/models";
import type { SubmissionInput, SubmissionManifest } from "@splayflo/wire";
import { isRecord } from "@/types/typeguards";
import type { LegacyTextTranslation } from "./types";

export function translateV1TextSubmit(args: {
  fields: unknown;
  files: readonly Blob[];
  registry: ContractRegistry;
  defaultHost: HostId;
}): LegacyTextTranslation {
  const fail = (error: string): LegacyTextTranslation => ({
    ok: false,
    reason: "legacy_input_unrepresentable",
    error,
  });
  const fields = args.fields;
  const allowed = [
    "model",
    "prompt",
    "messages",
    "system",
    "mock",
    "maxTokens",
    "maxOutputTokens",
    "temperature",
    "topP",
    "frequencyPenalty",
    "presencePenalty",
    "seed",
    "effort",
    "vaultInstrument",
    "vaultTf",
    "vaultReportType",
  ];
  if (
    !isRecord(fields) ||
    Object.keys(fields).some((key) => !allowed.includes(key)) ||
    typeof fields.model !== "string" ||
    !fields.model ||
    (fields.mock !== undefined && typeof fields.mock !== "boolean")
  ) {
    return fail("Unsupported legacy execution fields");
  }
  const unavailable = providerWithoutEndpoints(fields.model);
  if (unavailable) {
    return fail(unavailable.reason);
  }
  const modelRef = parseModelRef(fields.model)
    ? fields.model
    : formatModelRef(args.defaultHost, fields.model);
  if ((fields.prompt !== undefined) === (fields.messages !== undefined)) {
    return fail("Provide one task envelope");
  }
  const inputs: SubmissionInput[] = [];
  let context: string | undefined;
  if (fields.system !== undefined) {
    if (typeof fields.system !== "string") {
      return fail("Invalid Context");
    }
    context = fields.system;
  }
  const addText = (text: string) => {
    if (text.trim()) {
      inputs.push({
        kind: "text",
        role: "prompt",
        origin: "input",
        inputKey: `legacy:${inputs.length}`,
        text,
        group: { key: "legacy", rank: 1, label: "Input 1 — legacy" },
      });
    }
  };
  if (fields.prompt !== undefined) {
    if (typeof fields.prompt !== "string") {
      return fail("Invalid prompt");
    }
    addText(fields.prompt);
  } else {
    if (
      !(Array.isArray(fields.messages) && fields.messages.length) ||
      fields.messages.length > 2
    ) {
      return fail(
        "Only one user and optional system message are representable"
      );
    }
    let users = 0;
    for (const [index, message] of fields.messages.entries()) {
      if (
        !isRecord(message) ||
        Object.keys(message).some((key) => !["role", "content"].includes(key))
      ) {
        return fail("Unsupported message fields");
      }
      if (message.role === "system") {
        if (
          index !== 0 ||
          context !== undefined ||
          typeof message.content !== "string"
        ) {
          return fail("Competing Context sources");
        }
        context = message.content;
      } else if (message.role === "user") {
        if (++users !== 1) {
          return fail("History is not representable");
        }
        if (typeof message.content === "string") {
          addText(message.content);
        } else if (Array.isArray(message.content)) {
          for (const part of message.content) {
            if (!isRecord(part)) {
              return fail("Invalid typed part");
            }
            if (
              part.type === "text" &&
              Object.keys(part).every((key) =>
                ["type", "text"].includes(key)
              ) &&
              typeof part.text === "string"
            ) {
              addText(part.text);
            } else if (
              part.type === "image" &&
              Object.keys(part).every((key) =>
                ["type", "image"].includes(key)
              ) &&
              typeof part.image === "number" &&
              Number.isSafeInteger(part.image) &&
              part.image >= 0 &&
              part.image < args.files.length
            ) {
              inputs.push({
                kind: "image",
                role: "messageImages",
                inputKey: `legacy:${inputs.length}`,
                fileIndex: part.image,
              });
            } else {
              return fail("Unsupported typed content");
            }
          }
        } else {
          return fail("Invalid user message");
        }
      } else {
        return fail("Assistant/tool/history cannot become User");
      }
    }
    if (users !== 1) {
      return fail("A user message is required");
    }
  }
  const used = new Set(
    inputs.flatMap((input) => (input.kind === "image" ? [input.fileIndex] : []))
  );
  if (used.size !== args.files.length) {
    return fail("Unused legacy uploads");
  }
  const settings: ResolvedSetting[] = [];
  if (fields.maxTokens !== undefined && fields.maxOutputTokens !== undefined) {
    return fail("Competing output-token limits");
  }
  for (const key of [
    "maxOutputTokens",
    "temperature",
    "topP",
    "frequencyPenalty",
    "presencePenalty",
    "seed",
  ]) {
    const value =
      key === "maxOutputTokens"
        ? (fields.maxOutputTokens ?? fields.maxTokens)
        : fields[key];
    if (value !== undefined) {
      if (typeof value !== "number" || !Number.isFinite(value)) {
        return fail(`Invalid ${key}`);
      }
      settings.push({ key, value, origin: "explicit" });
    }
  }
  if (fields.effort !== undefined) {
    if (typeof fields.effort !== "string" || !fields.effort) {
      return fail("Invalid effort");
    }
    settings.push({ key: "effort", value: fields.effort, origin: "explicit" });
  }
  const ancillary: Record<string, string> = {};
  for (const key of ["vaultInstrument", "vaultTf", "vaultReportType"]) {
    if (fields[key] !== undefined) {
      if (typeof fields[key] !== "string" || !fields[key].trim()) {
        return fail(`Invalid ${key}`);
      }
      ancillary[key] = fields[key];
    }
  }
  const plan = resolveOperation(args.registry, {
    modelRef,
    outputModality: "text",
    user: "",
    context: context ?? "",
    settings,
    connections: inputs.map((input) => ({
      inputKey: input.inputKey,
      intent: { kind: "explicit", role: input.role },
      datatype: input.kind,
      shape: "scalar",
      materialization: "resolved",
      values: [
        {
          valueKey: input.inputKey,
          datatype: input.kind,
          ...(input.kind === "text" ? { text: input.text } : {}),
        },
      ],
    })),
  });
  if (plan.state !== "ready") {
    return fail(plan.issues.map((issue) => issue.message).join(" "));
  }
  if (context?.trim()) {
    inputs.unshift({
      kind: "text",
      role: "context",
      origin: "context",
      inputKey: "context",
      text: context,
    });
  }
  const manifest: SubmissionManifest = {
    version: 2,
    modelRef,
    operationId: plan.operationId,
    outputModality: "text",
    contract: { ...plan.contract },
    inputs,
    settings,
    mock: fields.mock === true,
  };
  return { ok: true, manifest, ancillary };
}
