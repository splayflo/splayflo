import { FLARE_CONTRACT } from "@splayflo/models/contracts/models/fal/flare";
import { FLUX3MAX_CONTRACT } from "@splayflo/models/contracts/models/fal/flux3Max";
import { GEMINIOMNIFLASH11_CONTRACT } from "@splayflo/models/contracts/models/fal/geminiOmniFlash11";
import { GROKIMAGE_CONTRACT } from "@splayflo/models/contracts/models/fal/grokImage";
import { H3MAX_CONTRACT } from "@splayflo/models/contracts/models/fal/h3Max";
import { H3TURBO_CONTRACT } from "@splayflo/models/contracts/models/fal/h3Turbo";
import { NANOBANANA21_CONTRACT } from "@splayflo/models/contracts/models/fal/nanoBanana21";
import { QWENIMAGE_CONTRACT } from "@splayflo/models/contracts/models/fal/qwenImage";
import { SCHNELL_CONTRACT } from "@splayflo/models/contracts/models/fal/schnell";
import { SEEDANCE20_CONTRACT } from "@splayflo/models/contracts/models/fal/seedance20";
import { SEEDANCE20FAST_CONTRACT } from "@splayflo/models/contracts/models/fal/seedance20Fast";
import { SEEDANCE20MINI_CONTRACT } from "@splayflo/models/contracts/models/fal/seedance20Mini";
import { SEEDANCE20US_CONTRACT } from "@splayflo/models/contracts/models/fal/seedance20Us";
import { SEEDANCE25_CONTRACT } from "@splayflo/models/contracts/models/fal/seedance25";
import { SEEDANCE25US_CONTRACT } from "@splayflo/models/contracts/models/fal/seedance25Us";
import { WAN30_CONTRACT } from "@splayflo/models/contracts/models/fal/wan30";
import { MAIFLASH_CONTRACT } from "@splayflo/models/contracts/models/openrouter/maiFlash";
import { MUSEIMAGE_CONTRACT } from "@splayflo/models/contracts/models/openrouter/museImage";

/**
 * fal video records reviewed on their own date (2026-10-06): Seedance 2.0 and
 * 2.5 with text-to-video and frames, Gemini Omni Flash 1.1 and Wan 3.0 with
 * frames only.
 */
export const VIDEO_CONTRACTS_2026_10_06 = [
  SEEDANCE20_CONTRACT,
  SEEDANCE20FAST_CONTRACT,
  SEEDANCE20MINI_CONTRACT,
  SEEDANCE20US_CONTRACT,
  SEEDANCE25_CONTRACT,
  SEEDANCE25US_CONTRACT,
  GEMINIOMNIFLASH11_CONTRACT,
  WAN30_CONTRACT,
];

/**
 * The fal image record reviewed on its own date (2026-10-07): Nano Banana 2.1
 * with text-to-image and edit.
 */
export const IMAGE_CONTRACTS_2026_10_07 = [NANOBANANA21_CONTRACT];

/**
 * The fal video record reviewed on its own date (2026-10-22): FLUX 3 Max with
 * text-to-video, first frame and keyframes.
 */
export const VIDEO_CONTRACTS_2026_10_22 = [FLUX3MAX_CONTRACT];

export const MEDIA_CONTRACTS = [
  SCHNELL_CONTRACT,
  FLARE_CONTRACT,
  QWENIMAGE_CONTRACT,
  GROKIMAGE_CONTRACT,
  H3MAX_CONTRACT,
  H3TURBO_CONTRACT,
  MUSEIMAGE_CONTRACT,
  MAIFLASH_CONTRACT,
  ...IMAGE_CONTRACTS_2026_10_07,
  ...VIDEO_CONTRACTS_2026_10_06,
  ...VIDEO_CONTRACTS_2026_10_22,
];
