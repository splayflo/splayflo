import {
  Button,
  cn,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Input,
  Label,
} from "@splayflo/uikit";
import { useId, useState } from "react";
import type { AgentConnection } from "./types";

export function RenameAgentDialog({
  connection,
  disabled,
  onSave,
}: {
  connection: AgentConnection;
  disabled: boolean;
  onSave: (label: string) => void;
}) {
  const field = useId();
  const hint = useId();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(connection.label);
  const label = draft.trim();
  const invalid = !label || label.length > 64 || /\p{Cc}/u.test(draft);
  const canSave = !(disabled || invalid || label === connection.label);
  return (
    <Dialog
      onOpenChange={(next) => {
        if (next) {
          setDraft(connection.label);
        }
        setOpen(next);
      }}
      open={open}
    >
      <DialogTrigger asChild>
        <Button disabled={disabled} size="sm" type="button" variant="plain">
          Rename agent
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Rename agent</DialogTitle>
          <DialogDescription>
            Agent ID <code className="break-all">{connection.id}</code>
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (canSave) {
              setOpen(false);
              onSave(label);
            }
          }}
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor={field}>Agent name</Label>
            <Input
              aria-describedby={hint}
              aria-invalid={invalid}
              autoComplete="off"
              id={field}
              onChange={(event) => setDraft(event.target.value)}
              value={draft}
            />
            <p
              className={cn(
                "text-xs transition-colors",
                invalid ? "text-destructive" : "text-muted-foreground"
              )}
              id={hint}
            >
              Use 1–64 characters without control characters. Past edits keep
              the name used at the time.
            </p>
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="plain">
                Cancel
              </Button>
            </DialogClose>
            <Button disabled={!canSave} type="submit">
              Save name
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
