import type { MouseEvent, ReactNode } from "react";
import { Button, IconButton } from "@/components/Button";
import {
  CircleCheck as CircleCheckIcon,
  type IconComponent,
  Info as InfoIcon,
  OctagonX as OctagonXIcon,
  TriangleAlert as TriangleAlertIcon,
  X as XIcon,
} from "@/icons";
import { cn } from "@/utils/cn";

export type ToastTone = "neutral" | "success" | "info" | "warning" | "error";

export interface ToastAction {
  label: ReactNode;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
}

export interface ToastCardProps {
  action?: ToastAction;
  description?: ReactNode;
  /** Renders the close button, last in the row. Omit for no close button. */
  onClose?: () => void;
  title: ReactNode;
  tone: ToastTone;
}

const TONE_ICON: Record<ToastTone, IconComponent | null> = {
  neutral: null,
  success: CircleCheckIcon,
  info: InfoIcon,
  warning: TriangleAlertIcon,
  error: OctagonXIcon,
};

const TONE_ICON_CLASS: Record<ToastTone, string> = {
  neutral: "",
  success: "text-badge-success-text",
  info: "text-badge-info-text",
  warning: "text-badge-warning-text",
  error: "text-badge-danger-text",
};

/**
 * The toast card: a glass panel on the canvas chrome plane. The tone lives in
 * the icon alone; surface and border stay neutral for every tone. The action
 * is the row's primary control (`solid`, as node Run), and the close button
 * always sits last, on the right, as it does on nodes.
 *
 * Width is sonner's `--width`, capped by the list sonner lays it out in.
 */
export function ToastCard({
  action,
  description,
  onClose,
  title,
  tone,
}: ToastCardProps) {
  const Icon = TONE_ICON[tone];

  return (
    <div
      className="flex w-(--width) max-w-full select-none items-center gap-3 rounded-box border border-glass-border-strong bg-glass-bg-heavy py-3 pr-3 pl-4 font-body text-foreground shadow-glass backdrop-blur-[16px]"
      data-slot="toast"
      data-tone={tone}
    >
      {Icon && (
        <Icon
          aria-hidden
          className={cn("size-4 shrink-0", TONE_ICON_CLASS[tone])}
        />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-balance font-medium text-sm leading-5">{title}</p>
        {description && (
          <p className="text-muted-foreground text-xs leading-4">
            {description}
          </p>
        )}
      </div>
      {action && (
        <Button onClick={action.onClick} size="sm" variant="solid">
          {action.label}
        </Button>
      )}
      {onClose && (
        <IconButton
          icon={XIcon}
          label="Close toast"
          onClick={onClose}
          size="sm"
          variant="outline"
        />
      )}
    </div>
  );
}
