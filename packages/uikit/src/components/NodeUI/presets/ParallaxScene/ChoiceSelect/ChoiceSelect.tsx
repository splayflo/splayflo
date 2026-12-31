import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/Select";

type ChoiceSelectProps<T extends string> = {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  disabled?: boolean;
  portalContainer?: HTMLElement | null;
  onChange: (value: T) => void;
};

export function ChoiceSelect<T extends string>({
  label,
  options,
  value,
  disabled,
  portalContainer,
  onChange,
}: ChoiceSelectProps<T>) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-meta text-muted-foreground">{label}</span>
      <Select
        disabled={disabled}
        onValueChange={(next) => {
          const option = options.find((item) => item.value === next);
          if (option) {
            onChange(option.value);
          }
        }}
        value={value}
      >
        <SelectTrigger aria-label={label} size="xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent portalContainer={portalContainer}>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
