import {
  IMAGE_CONTRACTS_2026_10_07,
  MEDIA_CONTRACTS,
  VIDEO_CONTRACTS_2026_10_06,
  VIDEO_CONTRACTS_2026_10_22,
} from "@splayflo/models/contracts/fixtures/mediaContracts";
import {
  CHAT_CONTRACTS_2026_10_16,
  CLAUDE_CONTRACTS_2026_10_16,
  NAMING_CONTRACTS_2026_10_23,
  OPENAI_CHAT_CONTRACTS_2026_11_24,
  TEXT_CONTRACTS,
} from "@splayflo/models/contracts/fixtures/textContracts";
import { BYTEDANCE_UPSCALER_CONTRACT } from "@splayflo/models/contracts/models/fal/bytedanceUpscaler";
import { ELEVENLABS_SOUND_EFFECTS_CONTRACT } from "@splayflo/models/contracts/models/fal/elevenlabsSoundEffects";
import { FILM_CONTRACT } from "@splayflo/models/contracts/models/fal/film";
import { FLARE26_CONTRACT } from "@splayflo/models/contracts/models/fal/flare26";
import { GEMINI_OMNI_FLASH_12_CONTRACT } from "@splayflo/models/contracts/models/fal/geminiOmniFlash12";
import { GEMINI_OMNI_FLASH_12_VARIANTS } from "@splayflo/models/contracts/models/fal/geminiOmniFlash12Variants";
import { H3MAX_CONTRACT } from "@splayflo/models/contracts/models/fal/h3Max";
import { H3TURBO_CONTRACT } from "@splayflo/models/contracts/models/fal/h3Turbo";
import {
  MAI_IMAGE_27_CONTRACTS,
  MAI_IMAGE_27_REVIEWED_ON,
} from "@splayflo/models/contracts/models/fal/maiImage27";
import { MARIGOLD_CONTRACT } from "@splayflo/models/contracts/models/fal/marigold";
import { MESHY_T25_CONTRACT } from "@splayflo/models/contracts/models/fal/meshyT25";
import { FAL_MUSEIMAGE_CONTRACT } from "@splayflo/models/contracts/models/fal/museImage";
import {
  NANO_BANANA_3_CONTRACTS,
  NANO_BANANA_3_REVIEWED_ON,
} from "@splayflo/models/contracts/models/fal/nanoBanana3";
import {
  PIXVERSE_C1_CONTRACT,
  PIXVERSE_C1_REVIEWED_ON,
} from "@splayflo/models/contracts/models/fal/pixverseC1";
import { RIFE_CONTRACT } from "@splayflo/models/contracts/models/fal/rife";
import { SAM_3D_OBJECTS_CONTRACT } from "@splayflo/models/contracts/models/fal/sam3dObjects";
import { SAM3_IMAGE_CONTRACT } from "@splayflo/models/contracts/models/fal/sam3Image";
import { SEED_VR_IMAGE_UPSCALER_CONTRACT } from "@splayflo/models/contracts/models/fal/seedVrImageUpscaler";
import { TRIPO_P2_CONTRACT } from "@splayflo/models/contracts/models/fal/tripoP2";
import {
  KIE_GROK_VIDEO_CONTRACT,
  KIE_GROK_VIDEO_REVIEWED_ON,
} from "@splayflo/models/contracts/models/kie/grokImagineVideo15";
import { KIE_MINIMAX_H3_IMAGE_CONTRACT } from "@splayflo/models/contracts/models/kie/minimaxH3Image";
import { KIE_NANO_BANANA_21_CONTRACT } from "@splayflo/models/contracts/models/kie/nanoBanana21";
import {
  SUNO_AUDIO_CONTRACTS,
  SUNO_AUDIO_REVIEWED_ON,
} from "@splayflo/models/contracts/models/kie/sunoAudio";
import { VERCEL_GEMINI38_FLASH_TEXT } from "@splayflo/models/contracts/models/vercel/gemini38FlashText";
import type {
  Approval,
  HostedModelContract,
} from "@splayflo/models/contracts/types";

/**
 * The production grant. A checked-in record is a candidate until it is listed
 * here. Each approval names its review date and basis.
 */
export const REVIEWED_ON = "2026-10-05";
const REASON =
  "Reviewed for activation: captured provider evidence, exact codec binding, independent positive and negative conformance fixtures (slices A-D)";
export const VIDEO_REVIEWED_ON = "2026-10-06";
export const MINIMAX_EXPANSION_REVIEWED_ON = "2026-11-10";
const VIDEO_REASON =
  "Reviewed for activation: captured fal schemas 2026-10-06 checked in byte for byte, exact first/last-frame codec (and text-to-video where declared), conformance case per operation; no real provider run yet";
export const IMAGE_REVIEWED_ON = "2026-10-31";
const IMAGE_REASON =
  "Reviewed for activation: captured fal schemas 2026-10-07, exact text-to-image and edit codec, conformance case per operation; fal's edit documentation confirms 14 references on 2026-10-31; no real provider run yet";
export const INTERPOLATION_REVIEWED_ON = "2026-10-07";
const INTERPOLATION_REASON =
  "Reviewed for activation: captured fal schemas 2026-10-06 checked in byte for byte, exact video_url/num_frames/loop codec, the video uploaded to fal storage before the queue submit, conformance case per operation; no real provider run yet";
const MARIGOLD_REASON =
  "Reviewed for activation: captured fal schema 2026-10-04, exact Source/seed codec, singular Spectral depth output, admission negatives; no real provider run yet";
export const UPSCALE_REVIEWED_ON = "2026-10-12";
const UPSCALE_REASON =
  "Reviewed for activation: captured fal schema 2026-10-12 checked in byte for byte, exact video_url and seven-setting codec, target_resolution and scale_ratio sent only when set, the video uploaded to fal storage before the queue submit, conformance case; no real provider run yet";

export const MODEL3D_REVIEWED_ON = "2026-10-26";
const SAM_REASON =
  "The fal schema was captured on 2026-10-25. The model's pricing page listed $0.02 per generation that day. Two observed responses included a plain GLB under model_glb. A prompt is required because fal defaults it to 'car'. No paid test run.";
const TRIPO_REASON =
  "The fal schema was captured on 2026-10-25. The model's pricing page listed $1.00 to $1.30 depending on texture that day. With quads, the observed result had one FBX under model_mesh, model_urls.fbx and model_urls.base_model. A face_limit above 25,000 with quads returned 422. No paid test run.";

export const FLUX_REVIEWED_ON = "2026-10-22";
const FLUX_REASON =
  "fal schemas captured 2026-10-22 and checked in byte for byte; conformance cases for text, first-frame and keyframes; no real provider run yet";

export const CLAUDE_REVIEWED_ON = "2026-10-16";
const CLAUDE_REASON =
  "Reviewed against Anthropic's models, vision and effort docs on 2026-10-16. The SDK recognizes all four model IDs. Single-turn message codec with maxOutputTokens, effort and a conformance case per operation. Conversation capability removed on 2026-11-24.";

export const CHAT_REVIEWED_ON = "2026-10-16";
const CHAT_REASON =
  "Reviewed for activation: Vercel AI Gateway model list captured 2026-10-16 and checked in byte for byte, message codec with maxOutputTokens and temperature, implicit caching, conversation turns; no real provider run yet";

export const NAMING_REVIEWED_ON = "2026-10-23";
const NAMING_REASON =
  "Reviewed for activation: replaces openai/gpt-4.1-nano, which OpenAI retires on 2026-10-23; Vercel AI Gateway and OpenRouter model lists captured 2026-10-23 and checked in byte for byte, message codec with maxOutputTokens and an OpenAI reasoning effort (providerOptions.openai.reasoningEffort on Vercel, providerOptions.openrouter.reasoning.effort on OpenRouter), naming sends effort none";

function approve(
  record: HostedModelContract,
  reason: string,
  reviewedOn: string = REVIEWED_ON
): HostedModelContract {
  const approval: Approval = {
    state: "approved",
    reviewedOn,
    reason,
  };
  return {
    ...record,
    operations: record.operations.map((operation) => ({
      ...operation,
      approval,
    })),
  };
}

export const REVIEWED_CONTRACTS: readonly HostedModelContract[] = [
  ...MAI_IMAGE_27_CONTRACTS.map((record) =>
    approve(
      record,
      "Captured fal generation and edit schemas, with exact endpoint and ordered reference request conformance. WebP is the Muse output default. No live provider run.",
      MAI_IMAGE_27_REVIEWED_ON
    )
  ),
  approve(
    PIXVERSE_C1_CONTRACT,
    "Captured the four official fal C1 schemas and prices; covered routing and exact provider requests with mocks.",
    PIXVERSE_C1_REVIEWED_ON
  ),
  approve(
    SEED_VR_IMAGE_UPSCALER_CONTRACT,
    "Captured fal schema and independent admission conformance; no paid verification run",
    "2026-11-16"
  ),
  ...NANO_BANANA_3_CONTRACTS.map((record) =>
    approve(
      record,
      "Captured fal schemas and exact generation, ordered reference edit, and single-source upscale request conformance. No paid provider run.",
      NANO_BANANA_3_REVIEWED_ON
    )
  ),
  ...SUNO_AUDIO_CONTRACTS.map((record) =>
    approve(
      record,
      "Reviewed the captured Music and Sounds schemas and exact V6 requests, both terminal shapes, and per-operation result origins verified against four retained native MP3s. New submission verification uses fixtures.",
      SUNO_AUDIO_REVIEWED_ON
    )
  ),
  approve(
    ELEVENLABS_SOUND_EFFECTS_CONTRACT,
    "Generate Sound approved on 2026-11-13 using the official fal schema, text and audio codec checks and admission cases. No paid call.",
    "2026-11-13"
  ),
  approve(
    FAL_MUSEIMAGE_CONTRACT,
    "Replace on fal approved with the schema captured on 2026-11-10 and checks for reference images, formats and admission. Output is roughly 2.5 megapixels with no resolution or lossless controls. No paid provider run.",
    "2026-11-10"
  ),
  ...GEMINI_OMNI_FLASH_12_VARIANTS.map((record) =>
    approve(
      record,
      "Captured fal endpoint schema and codec/admission conformance. No paid provider run.",
      "2026-11-07"
    )
  ),
  approve(
    GEMINI_OMNI_FLASH_12_CONTRACT,
    "Captured fal schema, ordered reference media codec and admission conformance. No paid provider run.",
    "2026-11-07"
  ),
  approve(
    FLARE26_CONTRACT,
    "fal schemas captured 2026-11-05; text-to-image and reference-image codec conformance; no paid provider run",
    "2026-11-05"
  ),
  approve(
    VERCEL_GEMINI38_FLASH_TEXT,
    "Vercel catalog captured 2026-10-29; Google object detection documentation; existing message-image codec, conformance positives and admission negatives; no paid verification calls",
    "2026-10-29"
  ),
  ...[...TEXT_CONTRACTS, ...MEDIA_CONTRACTS].map((record) =>
    record === H3MAX_CONTRACT || record === H3TURBO_CONTRACT
      ? approve(
          record,
          "Captured official fal schemas 2026-11-10; prompt expansion defaults and explicit values verified through codec/admission conformance; no real provider run yet",
          MINIMAX_EXPANSION_REVIEWED_ON
        )
      : VIDEO_CONTRACTS_2026_10_06.includes(record)
        ? approve(record, VIDEO_REASON, VIDEO_REVIEWED_ON)
        : VIDEO_CONTRACTS_2026_10_22.includes(record)
          ? approve(record, FLUX_REASON, FLUX_REVIEWED_ON)
          : IMAGE_CONTRACTS_2026_10_07.includes(record)
            ? approve(record, IMAGE_REASON, IMAGE_REVIEWED_ON)
            : CLAUDE_CONTRACTS_2026_10_16.includes(record)
              ? approve(record, CLAUDE_REASON, CLAUDE_REVIEWED_ON)
              : CHAT_CONTRACTS_2026_10_16.includes(record)
                ? approve(record, CHAT_REASON, CHAT_REVIEWED_ON)
                : NAMING_CONTRACTS_2026_10_23.includes(record)
                  ? approve(record, NAMING_REASON, NAMING_REVIEWED_ON)
                  : OPENAI_CHAT_CONTRACTS_2026_11_24.includes(record)
                    ? approve(
                        record,
                        "Vercel AI Gateway catalog and effort mapping reviewed, text and image conversation with implicit caching, mock conformance. No live provider run.",
                        "2026-11-24"
                      )
                    : approve(record, REASON)
  ),
  approve(MARIGOLD_CONTRACT, MARIGOLD_REASON),
  approve(
    SAM3_IMAGE_CONTRACT,
    "Captured official SAM 3 image schema; required object prompt, raw single PNG mask, independent codec conformance and admission tests; mock-only implementation verification",
    "2026-11-01"
  ),
  approve(RIFE_CONTRACT, INTERPOLATION_REASON, INTERPOLATION_REVIEWED_ON),
  approve(FILM_CONTRACT, INTERPOLATION_REASON, INTERPOLATION_REVIEWED_ON),
  approve(BYTEDANCE_UPSCALER_CONTRACT, UPSCALE_REASON, UPSCALE_REVIEWED_ON),
  approve(SAM_3D_OBJECTS_CONTRACT, SAM_REASON, MODEL3D_REVIEWED_ON),
  approve(TRIPO_P2_CONTRACT, TRIPO_REASON, MODEL3D_REVIEWED_ON),
  approve(
    MESHY_T25_CONTRACT,
    "Meshy T2.5 static GLB on fal. Independently reviewed exact endpoint, schema, price, admission, and artifact compatibility.",
    "2026-11-30"
  ),
  approve(
    KIE_GROK_VIDEO_CONTRACT,
    "Captured Kie Market schema; reviewed text, single-reference and pinned-frame operations with offline job conformance.",
    KIE_GROK_VIDEO_REVIEWED_ON
  ),
  ...[KIE_NANO_BANANA_21_CONTRACT, KIE_MINIMAX_H3_IMAGE_CONTRACT].map(
    (record) =>
      approve(
        record,
        "Captured official Kie schemas with model-page response digests, independent codec and admission conformance for four operations, and simulated upload, task lookup, and durable job recovery. No live provider run.",
        "2026-11-17"
      )
  ),
];
