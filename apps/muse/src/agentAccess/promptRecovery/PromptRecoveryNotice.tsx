import {
  nativePromptSnapshotMarkdown,
  type StoredPromptRecovery,
} from "@splayflo/flow";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  ExpandBlock,
  MarkdownEditor,
} from "@splayflo/uikit";
import { AnimatePresence, useIsPresent } from "motion/react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";

const CHOICES: readonly ("draft" | "merged")[] = ["draft", "merged"];

export function PromptRecoveryNotice({
  record,
  choose,
  retry,
  focusPrompt,
}: {
  record: StoredPromptRecovery;
  choose: (choice: "draft" | "merged") => Promise<boolean>;
  retry: () => void;
  focusPrompt: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [retryMessage, setRetryMessage] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const present = useIsPresent();
  useLayoutEffect(() => {
    if (
      !present &&
      trigger.current !== null &&
      trigger.current === document.activeElement
    ) {
      focusPrompt();
    }
  }, [focusPrompt, present]);
  const conflict = record.conflict;
  const draft = useMemo(
    () => nativePromptSnapshotMarkdown(record.draft),
    [record.draft]
  );
  const merged = useMemo(
    () =>
      conflict === undefined
        ? ""
        : nativePromptSnapshotMarkdown(conflict.merged),
    [conflict]
  );
  if (conflict === undefined) {
    return null;
  }

  return (
    <ExpandBlock>
      <div className="nodrag nowheel flex flex-col gap-1 pt-1.5">
        <output className="text-meta text-muted-foreground">
          {record.decision === undefined
            ? "Your draft differs from the shared prompt."
            : "Checking your prompt choice."}
        </output>
        <Button
          className="self-start"
          onClick={() => setOpen(true)}
          ref={trigger}
          size="sm"
          type="button"
          variant="outline"
        >
          Compare versions
        </Button>
        <Dialog onOpenChange={setOpen} open={open}>
          <DialogContent
            className="max-w-3xl"
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              if (
                present &&
                trigger.current?.isConnected &&
                trigger.current.closest("[inert]") === null
              ) {
                trigger.current.focus();
              } else {
                focusPrompt();
              }
            }}
          >
            <DialogHeader>
              <DialogTitle>
                Recover {record.field === "context" ? "Context" : "User"} prompt
              </DialogTitle>
              <DialogDescription>
                Both versions are saved on this device. Choose which text Muse
                should keep.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-3 md:grid-cols-2">
              <div className="min-w-0 space-y-1">
                <h3 className="font-medium text-sm">My draft</h3>
                <div className="max-h-60 overflow-y-auto rounded-md border p-2">
                  <MarkdownEditor ariaLabel="My draft" readOnly value={draft} />
                </div>
              </div>
              <div className="min-w-0 space-y-1">
                <h3 className="font-medium text-sm">Merged prompt</h3>
                <div className="max-h-60 overflow-y-auto rounded-md border p-2">
                  <MarkdownEditor
                    ariaLabel="Merged prompt"
                    readOnly
                    value={merged}
                  />
                </div>
              </div>
            </div>
            <AnimatePresence initial={false}>
              {retryMessage ? (
                <ExpandBlock key="changed-prompt">
                  <output className="text-muted-foreground text-sm">
                    The prompt changed. Compare the latest versions and try
                    again.
                  </output>
                </ExpandBlock>
              ) : null}
            </AnimatePresence>
            <DialogFooter>
              <AnimatePresence initial={false}>
                {record.decision !== undefined ? (
                  <ExpandBlock key="check-choice">
                    <Button onClick={retry} type="button">
                      Check again
                    </Button>
                  </ExpandBlock>
                ) : (
                  CHOICES.map((choice) => (
                    <ExpandBlock key={choice}>
                      <Button
                        disabled={sending}
                        onClick={async () => {
                          setSending(true);
                          setRetryMessage(false);
                          try {
                            setRetryMessage(!(await choose(choice)));
                          } catch {
                            setRetryMessage(true);
                          } finally {
                            setSending(false);
                          }
                        }}
                        type="button"
                        variant={choice === "draft" ? "default" : "outline"}
                      >
                        {choice === "draft"
                          ? "Keep my draft"
                          : "Keep merged prompt"}
                      </Button>
                    </ExpandBlock>
                  ))
                )}
              </AnimatePresence>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </ExpandBlock>
  );
}
