import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/DropdownMenu";
import { ChevronDown } from "@/icons";
import { CHAT_COMPOSER_CONTROL_CLASS } from "./constants";

export type ChatSettingMenuProps = {
  label: string;
  /** One line under the label in the open menu. */
  hint?: string;
  /** Undefined while the model's own default applies. */
  value: string | undefined;
  options: readonly { value: string; label: string }[];
  disabled?: boolean;
  onChange(value: string): void;
};

/**
 * One list setting of the model (Effort) in the message box's toolbar: the
 * button names the setting and its value, the menu holds the choices.
 */
export function ChatSettingMenu({
  label,
  hint,
  value,
  options,
  disabled,
  onChange,
}: ChatSettingMenuProps) {
  const chosen = options.find((option) => option.value === value);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={chosen ? `${label}: ${chosen.label}` : label}
        className={CHAT_COMPOSER_CONTROL_CLASS}
        disabled={disabled}
      >
        <span className="truncate">
          {chosen ? (
            <>
              <span className="opacity-70">{label}</span> {chosen.label}
            </>
          ) : (
            label
          )}
        </span>
        <ChevronDown aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="w-60"
        collisionPadding={8}
        side="top"
      >
        <DropdownMenuLabel className="flex flex-col gap-0.5">
          <span className="text-foreground">{label}</span>
          {hint ? (
            <span className="font-normal font-sans text-meta leading-snug">
              {hint}
            </span>
          ) : null}
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup onValueChange={onChange} value={value ?? ""}>
          {options.map((option) => (
            <DropdownMenuRadioItem key={option.value} value={option.value}>
              {option.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
