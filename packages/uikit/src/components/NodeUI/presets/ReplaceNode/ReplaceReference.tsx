import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/Select";
import { Type } from "@/icons";
import { cn } from "@/utils/cn";
import {
  REPLACE_REFERENCE_OPTION_PREFIX,
  REPLACE_TEXT_ONLY_OPTION,
} from "./constants";
import { ReferenceThumbnail } from "./ReferenceThumbnail";
import type { ReferenceImage, Replacement } from "./types";

function TextReferenceIcon({ preview = false }: { preview?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center rounded bg-glass-inset-bg text-muted-foreground",
        preview ? "size-16" : "size-6"
      )}
      data-slot="text-reference-icon"
    >
      <Type className={cn(preview ? "size-7!" : "size-4")} />
    </span>
  );
}

export function ReplaceReference({
  value,
  textOnly = false,
  onChange,
  number,
  references,
}: {
  value: string | null;
  textOnly?: boolean;
  onChange: (
    patch: Partial<Pick<Replacement, "referenceId" | "textOnly">>
  ) => void;
  number: number;
  references: readonly ReferenceImage[];
}) {
  const reference = references.find((item) => item.id === value);
  const content = reference ? (
    <>
      <ReferenceThumbnail reference={reference} />
      <span className="min-w-0 truncate">{reference.name}</span>
    </>
  ) : textOnly ? (
    <>
      <TextReferenceIcon />
      <span className="min-w-0 truncate">Text only</span>
    </>
  ) : (
    <span className="text-muted-foreground">Reference</span>
  );
  return (
    <Select
      onValueChange={(selected) => {
        if (selected === REPLACE_TEXT_ONLY_OPTION) {
          onChange({ referenceId: null, textOnly: true });
          return;
        }
        const selectedReference = references.find(
          (item) => `${REPLACE_REFERENCE_OPTION_PREFIX}${item.id}` === selected
        );
        if (selectedReference) {
          onChange({ referenceId: selectedReference.id, textOnly: false });
        }
      }}
      value={
        textOnly
          ? REPLACE_TEXT_ONLY_OPTION
          : value
            ? `${REPLACE_REFERENCE_OPTION_PREFIX}${value}`
            : ""
      }
    >
      <SelectTrigger
        aria-label={`Reference for replacement ${number}`}
        className="min-w-0 pl-[calc(0.5rem_-_1px)] [&>[data-slot=select-value]]:min-w-0"
      >
        <SelectValue placeholder="Reference">
          <span className="flex min-w-0 items-center gap-2">{content}</span>
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem
          className="pl-1.5"
          textValue="Text only"
          value={REPLACE_TEXT_ONLY_OPTION}
        >
          <span className="flex items-center gap-2">
            <TextReferenceIcon preview />
            Text only
          </span>
        </SelectItem>
        {references.map((item) => (
          <SelectItem
            className="pl-1.5"
            key={item.id}
            textValue={item.name}
            value={`${REPLACE_REFERENCE_OPTION_PREFIX}${item.id}`}
          >
            <span className="flex items-center gap-2">
              <img
                alt=""
                className="size-16 shrink-0 rounded object-contain"
                height={64}
                src={item.src}
                width={64}
              />
              {item.name}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
