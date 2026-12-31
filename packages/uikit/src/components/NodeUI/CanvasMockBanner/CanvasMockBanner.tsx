import { useStore } from "@nanostores/react";
import { AnimatePresence } from "motion/react";
import { ExpandBlock } from "@/components/ExpandBlock";
import { CanvasNotice } from "@/components/NodeUI/CanvasNotices/CanvasNotice";
import { $llmMock } from "@/stores/llmMock";

/** Float in CanvasNotices on the canvas or take a row above a session card. */
export function CanvasMockBanner({ inline = false }: { inline?: boolean }) {
  const enabled = useStore($llmMock);
  const notice = enabled ? (
    <CanvasNotice>
      Mock LLM is on — responses are fake and do not call a provider.
    </CanvasNotice>
  ) : null;

  if (!inline) {
    return notice;
  }
  return (
    <AnimatePresence initial={false}>
      {notice === null ? null : (
        <ExpandBlock
          className="flex justify-center px-4 pt-2"
          containerClassName="w-full shrink-0"
          key="mock"
        >
          {notice}
        </ExpandBlock>
      )}
    </AnimatePresence>
  );
}
