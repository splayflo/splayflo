import {
  Button,
  ExpandBlock,
  instantIfReduced,
  MOTION_SPRING,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  useMotionReduced,
} from "@splayflo/uikit";
import { ChevronUp, Play } from "@splayflo/uikit/icons";
import { AnimatePresence, motion } from "motion/react";
import { ClipPreview } from "./ClipPreview";
import type { ClipSelectionRow } from "./planSequenceClips";

type SequenceClipRowProps = {
  row: ClipSelectionRow;
  preview: boolean;
  readOnly: boolean;
  onSelect: (overrideKey: string, value: string) => void;
  onPreview: () => void;
};

export function SequenceClipRow({
  row,
  preview,
  readOnly,
  onSelect,
  onPreview,
}: SequenceClipRowProps) {
  const { pair, versions, override, overrideKey, chosen } = row;
  const takeLabel = chosen
    ? `Take ${chosen.gen.sequence?.take ?? chosen.number}`
    : override
      ? "Unavailable"
      : "No clip";
  const canChoose =
    versions.length > 1 ||
    Boolean(override) ||
    (!chosen && versions.length > 0);
  const reduced = useMotionReduced();
  return (
    <motion.div
      className="flex flex-col"
      layout={reduced ? false : "position"}
      transition={instantIfReduced(MOTION_SPRING.settle, reduced)}
    >
      <div className="grid min-h-10 grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 py-1">
        <span className="break-words text-xs" title={pair.label}>
          {pair.label}
        </span>
        {canChoose ? (
          <Select
            disabled={readOnly}
            onValueChange={(value) => onSelect(overrideKey, value)}
            value={override ?? "follow"}
          >
            <SelectTrigger
              aria-label={`Clip for ${pair.label}`}
              className="w-auto"
              size="xs"
            >
              <SelectValue>{takeLabel}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="follow">Use default take</SelectItem>
              {versions.map((version) => (
                <SelectItem key={version.id} value={version.id}>
                  {version.gen.sequence?.take
                    ? `Take ${version.gen.sequence.take} · `
                    : ""}
                  v{version.number}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <span className="text-meta text-muted-foreground">{takeLabel}</span>
        )}
        <Button
          aria-expanded={Boolean(preview && chosen?.media)}
          aria-label={`Preview ${pair.label}`}
          disabled={!chosen?.media}
          onClick={onPreview}
          size="sm"
          variant={preview && chosen?.media ? "surface" : "ghost"}
        >
          {preview && chosen?.media ? (
            <ChevronUp aria-hidden className="size-4" />
          ) : (
            <Play aria-hidden className="size-4" />
          )}
        </Button>
      </div>
      <AnimatePresence initial={false}>
        {preview && chosen?.media && (
          <ExpandBlock className="pt-1" key="clip-preview">
            <ClipPreview
              assetId={chosen.media.assetId}
              label={`Preview of ${pair.label}, version ${chosen.number}`}
            />
          </ExpandBlock>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
