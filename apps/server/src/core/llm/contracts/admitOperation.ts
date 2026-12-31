import {
  type ContractRegistry,
  providerWithoutEndpoints,
  type RoutingRequest,
  resolveOperation,
} from "@splayflo/models";
import { MESHY_T25_CONTRACT_ID } from "@splayflo/models/contracts/models/fal/meshyT25";
import { checkMeshyT25Request } from "@splayflo/models/contracts/routing/checkMeshyT25Request";
import type { Model3dDiagnostic, SubmissionManifest } from "@splayflo/wire";
import { checkAccess } from "@/core/auth/checkAccess";
import type { Person } from "@/core/auth/types";
import { checkConversation } from "./checkConversation";
import { checkMuseAction } from "./checkMuseAction";
import { checkSegmentationGuidance } from "./checkSegmentationGuidance";
import { composeManifestPrompt } from "./composeManifestPrompt";
import { convertSubmissionFiles } from "./convertSubmissionFiles";
import { decodeSubmissionManifest } from "./decodeSubmissionManifest";
import { encodeOperation } from "./encodeOperation";
import { lastUserText } from "./lastUserText";
import { MeshyPictureFailure } from "./meshyPictureFailure";
import { requestDigest } from "./requestDigest";
import { submissionBytes } from "./submissionBytes";
import type { AcceptedSubmission, CheckedImage, CheckedVideo } from "./types";
export async function admitOperation(args: {
  registry: ContractRegistry;
  manifest: SubmissionManifest;
  files: ReadonlyMap<number, CheckedImage>;
  videos?: ReadonlyMap<number, CheckedVideo>;
  person: Person;
  hostAvailable: boolean;
}): Promise<
  | { ok: true; accepted: AcceptedSubmission }
  | {
      ok: false;
      code: "rejected";
      reason: "invalid_request" | "contract_changed" | "payload_too_large";
      error: string;
      diagnostic?: Model3dDiagnostic;
    }
> {
  const videos = args.videos ?? new Map<number, CheckedVideo>();
  const refuse = (
    error: string,
    reason:
      | "invalid_request"
      | "contract_changed"
      | "payload_too_large" = "invalid_request",
    diagnostic?: Model3dDiagnostic
  ) =>
    ({
      ok: false,
      code: "rejected",
      reason,
      error,
      ...(diagnostic ? { diagnostic } : {}),
    }) satisfies {
      ok: false;
      code: "rejected";
      reason: typeof reason;
      error: string;
      diagnostic?: Model3dDiagnostic;
    };
  const decoded = decodeSubmissionManifest(args.manifest);
  if (!decoded.ok) {
    return refuse(decoded.error);
  }
  const manifest = structuredClone(decoded.manifest);
  const unavailable = providerWithoutEndpoints(manifest.modelRef);
  if (unavailable) {
    return refuse(unavailable.reason);
  }
  const contract = args.registry.lookup(
    manifest.modelRef,
    manifest.operationId
  );
  if (!contract || contract.approval.state !== "approved") {
    return refuse("Operation is not approved");
  }
  if (
    !(
      checkAccess(args.person, { kind: "generate", mock: manifest.mock }) &&
      (manifest.mock || args.hostAvailable)
    )
  ) {
    return refuse("Generation access or host is unavailable");
  }
  if (
    contract.contractId !== manifest.contract.contractId ||
    contract.revision !== manifest.contract.revision ||
    contract.fingerprint !== manifest.contract.fingerprint
  ) {
    return refuse(
      "Operation contract changed; refresh requirements and start a new run",
      "contract_changed"
    );
  }
  if (contract.output.datatype !== manifest.outputModality) {
    return refuse("Operation does not match output or strategy");
  }
  const actionError = checkMuseAction(args.registry, manifest, args.files);
  if (actionError) {
    return refuse(actionError);
  }
  if (
    contract.operationId === "upscale" &&
    contract.strategy.id === "single-image" &&
    (manifest.conversation ||
      manifest.inputs.some((input) => input.kind === "text"))
  ) {
    return refuse("This operation does not accept text.");
  }
  const meshy = contract.contractId === MESHY_T25_CONTRACT_ID;
  if (meshy) {
    const text = manifest.inputs.filter((input) => input.kind === "text");
    const checked = checkMeshyT25Request(manifest.settings, text);
    if (!checked.ok || manifest.conversation || manifest.segmentationGuidance) {
      return refuse(
        checked.ok
          ? "Meshy accepts one Picture and an optional texture prompt."
          : checked.error,
        "invalid_request",
        "model3d_settings"
      );
    }
    manifest.inputs = manifest.inputs.flatMap<
      SubmissionManifest["inputs"][number]
    >((input) =>
      input.kind !== "text"
        ? [input]
        : checked.prompt
          ? [{ ...input, text: checked.prompt }]
          : []
    );
  }
  if (manifest.conversation) {
    const broken = checkConversation(contract, manifest);
    if (broken) {
      return refuse(broken);
    }
  }
  if (
    ["user", "context"].some(
      (origin) =>
        manifest.inputs.filter(
          (input) => input.kind === "text" && input.origin === origin
        ).length > 1
    )
  ) {
    return refuse("User and Context must each have one source");
  }
  const cap = contract.constraints.request.maxBytes;
  if (
    cap.kind === "known" &&
    submissionBytes(manifest, args.files, videos) > cap.value
  ) {
    return refuse(
      `This submission is larger than the operation's ${Math.round((cap.value / (1024 * 1024)) * 10) / 10} MB request limit`,
      "payload_too_large"
    );
  }
  let files: Map<number, CheckedImage>;
  try {
    files = await convertSubmissionFiles(contract, manifest, args.files);
  } catch (cause) {
    if (cause instanceof MeshyPictureFailure) {
      return refuse(
        cause.message,
        cause.diagnostic === "model3d_converted_bytes"
          ? "payload_too_large"
          : "invalid_request",
        cause.diagnostic
      );
    }
    return refuse(
      cause instanceof Error ? cause.message : "Media conversion failed"
    );
  }
  const used = new Set(
    manifest.inputs.flatMap((input) =>
      input.kind === "image" ? [input.fileIndex] : []
    )
  );
  if (
    used.size !== files.size ||
    [...used].some((index) => !files.has(index))
  ) {
    return refuse("Every file must have an indexed use");
  }
  const usedVideos = new Set(
    manifest.inputs.flatMap((input) =>
      input.kind === "video" ? [input.fileIndex] : []
    )
  );
  if (
    usedVideos.size !== videos.size ||
    [...usedVideos].some((index) => !videos.has(index))
  ) {
    return refuse("Every file must have an indexed use");
  }
  const request: RoutingRequest = {
    ...(contract.textPolicy.kind === "prompt" &&
    (contract.textPolicy.maxLength !== undefined ||
      contract.textPolicy.maxUtf8Bytes !== undefined)
      ? { composedPrompt: composeManifestPrompt(manifest) }
      : {}),
    modelRef: manifest.modelRef,
    outputModality: manifest.outputModality,
    settings: manifest.settings,
    user: manifest.conversation
      ? lastUserText(manifest.conversation.turns)
      : manifest.inputs
          .flatMap((input) =>
            input.kind === "text" && input.origin === "user" ? [input.text] : []
          )
          .join("\n"),
    context: manifest.inputs
      .flatMap((input) =>
        input.kind === "text" && input.origin === "context" ? [input.text] : []
      )
      .join("\n"),
    connections: manifest.inputs
      .filter((input) => input.kind !== "text" || input.origin === "input")
      .map((input) => ({
        inputKey: input.inputKey,
        intent: { kind: "explicit", role: input.role },
        datatype: input.kind,
        shape: "scalar",
        materialization: "resolved",
        ...(input.kind === "image" && input.role === "keyframes"
          ? { time: input.time }
          : {}),
        values: [
          {
            valueKey: input.inputKey,
            datatype: input.kind,
            ...(input.kind === "text" ? { text: input.text } : {}),
            ...(input.kind === "cameraPath"
              ? {
                  cameraPath: {
                    durationSeconds: input.durationSeconds,
                    keyframes: input.keyframes,
                  },
                }
              : {}),
            ...(input.kind === "image"
              ? { imageFacts: files.get(input.fileIndex) }
              : {}),
            ...(input.kind === "video"
              ? { videoFacts: videos.get(input.fileIndex) }
              : {}),
          },
        ],
      })),
  };
  const plan = resolveOperation(args.registry, request);
  if (plan.state !== "ready" || plan.operationId !== manifest.operationId) {
    return refuse(
      plan.state === "ready"
        ? "Operation selection disagrees"
        : plan.issues.map((issue) => issue.message).join(" "),
      "invalid_request",
      meshy ? "model3d_settings" : undefined
    );
  }
  manifest.settings = plan.settings;
  const guidanceError = checkSegmentationGuidance(contract, manifest, files);
  if (guidanceError) {
    return refuse(guidanceError);
  }
  try {
    const encoded = encodeOperation(contract, manifest, files, videos);
    const provenance = {
      version: 1,
      contract: manifest.contract,
      modelRef: manifest.modelRef,
      operationId: manifest.operationId,
      routePolicy: contract.routePolicy,
      output: contract.output,
      inputs: manifest.inputs.map((input) => ({
        inputKey: input.inputKey,
        role: input.role,
        ...(input.kind === "image"
          ? { sha256: files.get(input.fileIndex)?.sha256 }
          : {}),
        ...(input.kind === "video"
          ? { sha256: videos.get(input.fileIndex)?.sha256 }
          : {}),
      })),
      settings: manifest.settings,
      media: [...files.values()].flatMap(
        ({ dataUrl: _url, convertedFrom, ...facts }) => [
          ...(convertedFrom
            ? [
                {
                  sha256: convertedFrom.sha256,
                  mime: convertedFrom.mime,
                  bytes: convertedFrom.bytes,
                  width: convertedFrom.width,
                  height: convertedFrom.height,
                  ...(convertedFrom.alpha === undefined
                    ? {}
                    : { alpha: convertedFrom.alpha }),
                  conversions: [],
                },
              ]
            : []),
          {
            ...facts,
            conversions: convertedFrom
              ? [
                  { id: "webp-to-png", version: 1 } satisfies {
                    id: "webp-to-png";
                    version: 1;
                  },
                ]
              : [],
          },
        ]
      ),
      requestDigest: await requestDigest(manifest, args.files, videos),
      ...(manifest.segmentationGuidance
        ? { segmentationGuidance: manifest.segmentationGuidance }
        : {}),
    } satisfies AcceptedSubmission["provenance"];
    return {
      ok: true,
      accepted: { contract, manifest, files, videos, encoded, provenance },
    };
  } catch (cause) {
    return refuse(
      cause instanceof Error ? cause.message : "Operation could not be encoded"
    );
  }
}
