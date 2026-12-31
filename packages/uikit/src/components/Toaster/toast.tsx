import type { ReactNode } from "react";
import { toast as sonnerToast } from "sonner";
import {
  type ToastAction,
  ToastCard,
  type ToastTone,
} from "./ToastCard/ToastCard";

export interface ToastOptions {
  /** An action dismisses its toast after `onClick`, unless `onClick` calls
   *  `event.preventDefault()`. */
  action?: ToastAction;
  /** Defaults to true. */
  closeButton?: boolean;
  description?: ReactNode;
  /** Milliseconds; `Number.POSITIVE_INFINITY` keeps the toast until closed. */
  duration?: number;
  /** Raising an id that is still shown updates that toast in place. */
  id?: string | number;
  onAutoClose?: () => void;
  /** Fires when the toast is closed, swiped away, or dismissed by id. */
  onDismiss?: () => void;
}

type ToastId = string | number;

/**
 * Every toast renders UIKit's own card through sonner's `custom` slot, so
 * sonner places, stacks, times and swipes it, and paints none of it. The
 * close and action buttons dismiss through `sonnerToast.dismiss`, which is
 * also how sonner reports a swipe: `onDismiss` fires once either way.
 */
function showToast(
  tone: ToastTone,
  title: ReactNode,
  options: ToastOptions = {}
): ToastId {
  const {
    action,
    closeButton = true,
    description,
    duration,
    id,
    onAutoClose,
    onDismiss,
  } = options;

  return sonnerToast.custom(
    (toastId) => (
      <ToastCard
        action={
          action && {
            label: action.label,
            onClick: (event) => {
              action.onClick(event);
              if (!event.defaultPrevented) {
                sonnerToast.dismiss(toastId);
              }
            },
          }
        }
        description={description}
        onClose={closeButton ? () => sonnerToast.dismiss(toastId) : undefined}
        title={title}
        tone={tone}
      />
    ),
    {
      duration,
      // `custom` spreads these options over the id it generated for the
      // card, so an `id: undefined` key would erase it and the card would
      // dismiss an id sonner never stored.
      ...(id === undefined ? {} : { id }),
      onAutoClose: onAutoClose && (() => onAutoClose()),
      onDismiss: onDismiss && (() => onDismiss()),
    }
  );
}

const toast = Object.assign(
  (title: ReactNode, options?: ToastOptions) =>
    showToast("neutral", title, options),
  {
    success: (title: ReactNode, options?: ToastOptions) =>
      showToast("success", title, options),
    info: (title: ReactNode, options?: ToastOptions) =>
      showToast("info", title, options),
    warning: (title: ReactNode, options?: ToastOptions) =>
      showToast("warning", title, options),
    error: (title: ReactNode, options?: ToastOptions) =>
      showToast("error", title, options),
    /** Dismisses one toast by id, or every toast when called without one. */
    dismiss: (id?: ToastId) => sonnerToast.dismiss(id),
  }
);

export { toast };
