import { FONT_FAMILY } from "@/components/Compositor/constants";
import type { FontRequest } from "@/components/Compositor/types";

type FontLoader = { load: (font: string, text?: string) => Promise<unknown> };

/**
 * Passes each text so the right unicode-range subsets load. happy-dom has no
 * `document.fonts`; there the call is skipped.
 */
export async function loadCompositionFonts(
  requests: readonly FontRequest[],
  fonts: FontLoader | undefined = typeof document === "undefined"
    ? undefined
    : document.fonts
): Promise<void> {
  if (!fonts) {
    return;
  }
  await Promise.all(
    requests.map((request) =>
      fonts.load(`${request.sizePx}px ${FONT_FAMILY}`, request.text)
    )
  );
}
