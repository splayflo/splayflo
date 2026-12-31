import { atom } from "nanostores";
import type { WireBandPreview } from "@/utils/wireBands/types";

/** A held tie follows the pointer without writing intermediate positions to disk. */
export const $wireBandPreview = atom<WireBandPreview>(null);
