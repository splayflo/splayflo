import { MUSE_TEXT_PROMPT_FIELDS } from "@splayflo/wire";
import { replaceDefault } from "@/core/llm/contracts/museActionPolicy";
import { museInitialModel } from "@/core/llm/contracts/museInitialModel";
import rows from "./museCanvasCatalog.json";
export type AgentCard = {
  kind: string;
  title: string;
  dynamicTargets?: string[];
  sizeHint: { width: number; height: number };
  state: Record<string, unknown>;
  width?: number;
  height?: number;
  inputs: { handle: string; single: boolean }[];
  outputs: {
    handle: string;
    label: string;
    datatype: string;
    targets: string[];
    variations?: Partial<Record<string, string[]>>;
  }[];
  fragments: string[];
  localKeys: string[];
  settings: string[];
};
export const agentCards = new Map<string, AgentCard>(
  rows.map((row) => [row.kind, row])
);
const aliases = new Map([
  ["note", "textEditor"],
  ["generate_text", "llmText"],
  ["generate_image", "llmImage"],
  ["generate_video", "llmVideo"],
  ["generate_sound", "llmAudio"],
]);
export function agentCard(kind: unknown) {
  return typeof kind === "string"
    ? agentCards.get(aliases.get(kind) ?? kind)
    : undefined;
}
export function hasAgentPrompts(kind: unknown) {
  return (
    kind === "chat" ||
    agentCard(kind)?.fragments.includes("userPrompt") === true
  );
}
export function agentPromptField(kind: unknown, field: "context" | "user") {
  return kind === "chat" && field === "context"
    ? { key: "contextPrompt", handle: "chat-context", label: "Context" }
    : MUSE_TEXT_PROMPT_FIELDS[field];
}
function liveTargets(
  output: AgentCard["outputs"][number],
  data?: Record<string, unknown>
) {
  let datatype = data?.datatype;
  if (
    data?.kind === "trim" &&
    typeof data.media === "object" &&
    data.media !== null &&
    "kind" in data.media
  ) {
    datatype = data.media.kind;
  }
  const selector =
    data?.selector === "all" || data?.selector === "newestN" ? "all" : "newest";
  return typeof datatype === "string"
    ? (output.variations?.[`${datatype}/${selector}`] ?? output.targets)
    : output.targets;
}
export function catalogConnection(
  source: unknown,
  handle: unknown,
  target: unknown,
  input: unknown,
  data?: Record<string, unknown>
) {
  const card = agentCard(target);
  return (
    typeof input === "string" &&
    card !== undefined &&
    agentCard(source)?.outputs.some(
      (output) =>
        output.handle === handle &&
        liveTargets(output, data).includes(`${card.kind}/${input}`)
    ) === true
  );
}
export function catalogSingle(kind: unknown, handle: unknown) {
  return (
    agentCard(kind)?.inputs.some(
      (input) => input.handle === handle && input.single
    ) === true
  );
}
/** Resolve creation defaults without changing clipboard, import or existing card data. */
export function cardDefaults(card: AgentCard): Record<string, unknown> {
  switch (card.kind) {
    case "replace":
      return { ...card.state, modelRef: replaceDefault() };
    case "llmImage":
      return { ...card.state, modelRef: museInitialModel("image") };
    case "llmVideo":
      return { ...card.state, modelRef: museInitialModel("video") };
    case "llmAudio":
      return { ...card.state, modelRef: museInitialModel("audio") };
    case "llmText":
      return { ...card.state, modelRef: museInitialModel("text") };
    case "chat": {
      const modelRef = museInitialModel("chat");
      return modelRef === card.state.modelRef
        ? card.state
        : { ...card.state, modelRef, settings: {} };
    }
    default:
      return card.state;
  }
}
export function cardSettings(card: AgentCard) {
  return card.settings.filter(
    (key) =>
      ![
        "settingIntent",

        "imageAssetId",
        "model",
      ].includes(key)
  );
}
