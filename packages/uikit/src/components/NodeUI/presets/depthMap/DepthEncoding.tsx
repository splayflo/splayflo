import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/Select";
import { DEPTH_CONVENTION_LABELS, DEPTH_CONVENTION_OPTIONS } from "./constants";
import type { DepthConvention } from "./types";

export function DepthEncoding({
  convention,
  label,
  onChange,
}: {
  convention: DepthConvention;
  label: string;
  onChange?: (value: DepthConvention) => void;
}) {
  const description = DEPTH_CONVENTION_LABELS[convention];
  if (!onChange) {
    return <p className="text-meta text-muted-foreground">{description}</p>;
  }
  return (
    <div className="nodrag nokey nopan">
      <Select
        onValueChange={(value) => {
          const option = DEPTH_CONVENTION_OPTIONS.find(
            (item) => item.value === value
          );
          if (option) {
            onChange(option.value);
          }
        }}
        value={convention}
      >
        <SelectTrigger aria-label={label} size="xs">
          <SelectValue>
            <span className="font-sans">{description}</span>
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {DEPTH_CONVENTION_OPTIONS.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
