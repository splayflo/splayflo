import { Button, ExpandBlock } from "@splayflo/uikit";
import { AnimatePresence } from "motion/react";
import { describeAgentRefusal } from "./describeAgentRefusal";
import type { AgentCanvasAccess } from "./types";

export function AgentEligibilityNotice({
  eligibility,
  disabled,
  libraryConnected,
  refresh,
  onImportPrivateCopy,
  onRecoverFromExport,
}: {
  eligibility: AgentCanvasAccess["eligibility"];
  disabled: boolean;
  libraryConnected: boolean;
  refresh: () => void;
  onImportPrivateCopy?: () => void;
  onRecoverFromExport?: () => void;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-field border border-glass-border p-3">
      <p className="text-sm">{describeAgentRefusal(eligibility)}</p>
      {libraryConnected && onImportPrivateCopy !== undefined ? (
        <p className="text-muted-foreground text-sm">
          Connections with library access can also open an imported copy.
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <AnimatePresence initial={false}>
          {eligibility === "replacement_pending" ? (
            <ExpandBlock key="check-import">
              <Button
                disabled={disabled}
                onClick={refresh}
                size="sm"
                type="button"
                variant="outline"
              >
                Check import
              </Button>
            </ExpandBlock>
          ) : null}
        </AnimatePresence>
        {onRecoverFromExport === undefined ? null : (
          <Button
            disabled={disabled}
            onClick={onRecoverFromExport}
            size="sm"
            type="button"
            variant="outline"
          >
            Recover from complete export
          </Button>
        )}
        {onImportPrivateCopy === undefined ? null : (
          <Button
            disabled={disabled}
            onClick={onImportPrivateCopy}
            size="sm"
            type="button"
            variant="plain"
          >
            Import a copy
          </Button>
        )}
      </div>
    </div>
  );
}
