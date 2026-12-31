import type { ContractRegistry } from "@splayflo/models";
import { NAME_OUTPUT_TOKENS } from "@splayflo/models/contracts/routing/supportsMuseAction";
import type { ContractRef } from "@splayflo/wire";
import type { Person } from "@/core/auth/types";
import { filePartFromDataUrl } from "@/core/llm/adapters/gateway/image/filePartFromDataUrl";
import { buildNamePrompt } from "@/core/llm/nameNode/buildNamePrompt";
import {
  NAME_IMAGE_EFFORT,
  NAME_MODELS_BY_HOST,
} from "@/core/llm/nameNode/constants";
import { defaultHostId } from "@/core/llm/provider";
import { catalogGrant } from "./catalogGrant";
import { selectAction } from "./museActionPolicy";
import { prepareTextCall } from "./prepareTextCall";

export async function prepareNameCall(args: {
  body: Parameters<typeof buildNamePrompt>[0] & {
    mock?: boolean;
    modelRef?: string;
    operationId?: string;
    contract?: ContractRef;
  };
  person: Person;
  registry?: ContractRegistry;
}) {
  const host = defaultHostId();
  const registry = args.registry ?? (await catalogGrant()).registry;
  const text = args.body.imageDataUrl === undefined;
  const choice = selectAction(registry, text ? "nameText" : "nameImage", host);
  if (choice.status !== "configured") {
    return {
      ok: false,
      status: 400,
      body: {
        error:
          choice.status === "off"
            ? "Naming is disabled."
            : "No compatible naming operation is configured.",
      },
    } satisfies { ok: false; status: number; body: { error: string } };
  }
  const { modelRef: model, operationId, contract } = choice.operation;
  const pin = args.body;
  const legacy =
    pin.modelRef === undefined &&
    pin.operationId === undefined &&
    pin.contract === undefined;
  if (
    legacy
      ? model !== NAME_MODELS_BY_HOST[host]?.[text ? "text" : "image"]
      : pin.modelRef !== model ||
        pin.operationId !== operationId ||
        pin.contract?.contractId !== contract.contractId ||
        pin.contract.revision !== contract.revision ||
        pin.contract.fingerprint !== contract.fingerprint
  ) {
    return {
      ok: false,
      status: 409,
      body: {
        error:
          "Naming requirements changed. Refresh models before trying again.",
      },
    } satisfies { ok: false; status: number; body: { error: string } };
  }
  const prompt = buildNamePrompt(args.body);
  const form = new FormData();
  try {
    const messages = prompt.messages.map((message) => ({
      ...message,
      content:
        typeof message.content === "string"
          ? message.content
          : message.content.map((part) =>
              part.type === "image" && part.image
                ? { type: "image", image: 0 }
                : part
            ),
    }));
    if (args.body.imageDataUrl !== undefined) {
      const image = filePartFromDataUrl(args.body.imageDataUrl);
      if (!(image.data instanceof Uint8Array)) {
        throw new Error("Invalid image bytes");
      }
      form.append("images", new Blob([image.data], { type: image.mediaType }));
    }
    form.append(
      "fields",
      JSON.stringify({
        model,
        messages,
        maxOutputTokens: NAME_OUTPUT_TOKENS,
        ...(args.body.imageDataUrl === undefined
          ? {}
          : { effort: NAME_IMAGE_EFFORT }),
        mock: args.body.mock === true,
      })
    );
  } catch {
    return {
      ok: false,
      status: 400,
      body: { error: "Invalid naming image" },
    } satisfies { ok: false; status: number; body: { error: string } };
  }
  return prepareTextCall(
    new Request("http://localhost/api/llm/name", {
      method: "POST",
      body: form,
    }),
    args.person,
    registry
  );
}
