import * as React from "react";
import { ChevronDown } from "@/icons";
import { cn } from "@/utils/cn";
import { CHAT_COMPOSER_CONTROL_CLASS } from "./constants";

type ChatModelTriggerProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  /** The model's name, as the button shows it. */
  name: string;
};

/**
 * The model button in the message box's toolbar. It only opens: the host
 * wraps it in the popover that holds the picker (`PopoverTrigger asChild`).
 */
export const ChatModelTrigger = React.forwardRef<
  HTMLButtonElement,
  ChatModelTriggerProps
>(({ name, className, type, ...props }, ref) => (
  <button
    className={cn(CHAT_COMPOSER_CONTROL_CLASS, className)}
    data-slot="chat-model-trigger"
    ref={ref}
    type={type ?? "button"}
    {...props}
  >
    <span className="truncate">{name}</span>
    <ChevronDown aria-hidden />
  </button>
));
ChatModelTrigger.displayName = "ChatModelTrigger";
