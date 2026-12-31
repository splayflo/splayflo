import {
  Popover,
  PopoverContent,
  PopoverTrigger,
  Switch,
} from "@splayflo/uikit";
import * as React from "react";
import { LABELED_HELP_LINES, LABELED_LABEL } from "./constants";

type Preview = { name: string; url: string; width: number; height: number };

export type LabeledSwitchProps = {
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
  disabled: boolean;
  /** The references as they will be sent, framed; read when the popover opens. */
  previews: () => Promise<readonly Preview[]>;
};

function revokeAll(previews: readonly Preview[]) {
  for (const preview of previews) {
    URL.revokeObjectURL(preview.url);
  }
}

/**
 * The Inputs header's "Labeled" switch. The word opens a popover (a tap
 * works on iPad, a tooltip would not) that shows each reference framed as
 * it will be sent and says what the switch does.
 */
export function LabeledSwitch({
  checked,
  onCheckedChange,
  disabled,
  previews,
}: LabeledSwitchProps) {
  const [open, setOpen] = React.useState(false);
  const [shown, setShown] = React.useState<readonly Preview[]>([]);
  // Read once per opening: the node hands a new function on every render,
  // and each call draws and encodes every reference at full size.
  const previewsRef = React.useRef(previews);
  previewsRef.current = previews;

  React.useEffect(() => {
    if (!open) {
      return;
    }
    let active = true;
    let loaded: readonly Preview[] = [];
    previewsRef
      .current()
      .then((next) => {
        loaded = next;
        if (active) {
          setShown(next);
        } else {
          revokeAll(next);
        }
      })
      .catch(() => {
        // The popover still explains the switch without its thumbnails.
      });
    return () => {
      active = false;
      revokeAll(loaded);
      setShown([]);
    };
  }, [open]);

  return (
    <span className="flex items-center gap-1.5">
      <Popover onOpenChange={setOpen} open={open}>
        <PopoverTrigger asChild>
          <button
            className="text-muted-foreground text-xs underline decoration-dotted underline-offset-2"
            type="button"
          >
            {LABELED_LABEL}
          </button>
        </PopoverTrigger>
        <PopoverContent align="end" collisionPadding={8}>
          {shown.length > 0 ? (
            <ul className="mb-3 flex flex-wrap gap-2">
              {shown.map((preview) => (
                <li key={preview.url}>
                  <img
                    alt={preview.name}
                    className="h-20 w-auto rounded-field"
                    height={preview.height}
                    src={preview.url}
                    width={preview.width}
                  />
                </li>
              ))}
            </ul>
          ) : null}
          {LABELED_HELP_LINES.map((line) => (
            <p className="text-muted-foreground text-xs" key={line}>
              {line}
            </p>
          ))}
        </PopoverContent>
      </Popover>
      <Switch
        aria-label={LABELED_LABEL}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onCheckedChange}
        size="sm"
      />
    </span>
  );
}
