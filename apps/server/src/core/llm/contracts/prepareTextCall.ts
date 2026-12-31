import type { ContractRegistry } from "@splayflo/models";
import { MOCK_ONLY_CODE } from "@splayflo/wire";
import { MOCK_ONLY_MESSAGE } from "@/constants/server";
import { checkAccess } from "@/core/auth/checkAccess";
import type { Person } from "@/core/auth/types";
import { translateV1TextSubmit } from "@/core/llm/contracts/legacy/translateV1TextSubmit";
import { defaultHostId } from "@/core/llm/provider";
import { resolveModelRef } from "@/core/llm/resolveModelRef";
import type { LlmProvider, TextRequest } from "@/core/llm/types";
import { isRecord } from "@/types/typeguards";
import { admitOperation } from "./admitOperation";
import { catalogGrant } from "./catalogGrant";
import { inspectSubmissionFiles } from "./inspectSubmissionFiles";
import { readSubmissionForm } from "./readSubmissionForm";

export async function prepareTextCall(
  request: Request,
  person: Person,
  injectedRegistry?: ContractRegistry
): Promise<
  | {
      ok: true;
      provider: LlmProvider;
      modelRef: string;
      call: TextRequest;
      ancillary: Record<string, unknown>;
      conversationId?: string;
    }
  | {
      ok: false;
      status: number;
      body: { error: string; code?: string; reason?: string };
    }
> {
  const fail = (error: string, reason = "invalid_request", status = 400) =>
    ({
      ok: false,
      status,
      body: { code: "rejected", reason, error },
    }) satisfies {
      ok: false;
      status: number;
      body: { code: string; reason: string; error: string };
    };
  const form = await readSubmissionForm(request);
  if (!form.ok) {
    return fail(form.error, form.reason);
  }
  const mock =
    form.version === 2
      ? form.manifest.mock
      : isRecord(form.fields) && form.fields.mock === true;
  if (!checkAccess(person, { kind: "generate", mock })) {
    return {
      ok: false,
      status: 403,
      body: { code: MOCK_ONLY_CODE, error: MOCK_ONLY_MESSAGE },
    };
  }
  const registry = injectedRegistry ?? (await catalogGrant()).registry;
  if (form.version === 1 && form.image) {
    return fail(
      "Text uploads use images, not image",
      "legacy_input_unrepresentable"
    );
  }
  const translated =
    form.version === 1
      ? translateV1TextSubmit({
          fields: form.fields,
          files: form.images ?? [],
          registry,
          defaultHost: defaultHostId(),
        })
      : undefined;
  if (translated && !translated.ok) {
    return fail(translated.error, translated.reason);
  }
  const manifest =
    form.version === 2
      ? form.manifest
      : translated?.ok
        ? translated.manifest
        : undefined;
  if (!manifest || manifest.outputModality !== "text") {
    return fail("A text operation is required");
  }
  const inspected = await inspectSubmissionFiles(
    manifest,
    form.version === 2 ? form.files : (form.images ?? [])
  );
  if (!inspected.ok) {
    return fail(inspected.error, inspected.reason);
  }
  // The configured host (or a mock) is what the contract runs on; the active
  // provider only normalises a bare id and never grants permission.
  const resolved = resolveModelRef(manifest.modelRef, manifest.mock);
  const admitted = await admitOperation({
    registry,
    manifest,
    files: inspected.files,
    videos: inspected.videos,
    person,
    hostAvailable: resolved.ok,
  });
  if (!admitted.ok) {
    return fail(
      admitted.error,
      admitted.reason,
      admitted.reason === "contract_changed"
        ? 409
        : admitted.reason === "payload_too_large"
          ? 413
          : 400
    );
  }
  if (admitted.accepted.encoded.kind !== "sdk-text") {
    return fail("Text codec is required");
  }
  if (!resolved.ok) {
    return fail(resolved.error);
  }
  return {
    ok: true,
    conversationId: manifest.conversation?.sessionId,
    provider: resolved.provider,
    modelRef: manifest.modelRef,
    call: admitted.accepted.encoded.request,
    ancillary: translated?.ok ? translated.ancillary : {},
  };
}
