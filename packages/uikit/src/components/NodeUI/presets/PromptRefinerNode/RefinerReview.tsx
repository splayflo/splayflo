import { Textarea } from "../../../Textarea";
import { Node } from "../../Node";

export type RefinerReviewProps = {
  prompt: string;
  locked: boolean;
  onChange?: (prompt: string) => void;
};

export function RefinerReview({
  prompt,
  locked,
  onChange,
}: RefinerReviewProps) {
  if (locked) {
    return (
      <div className="flex flex-col gap-1.5" data-slot="refiner-review">
        <Node.SectionTitle>Prompt</Node.SectionTitle>
        <p className="wrap-break-word rounded-[0.5rem] border border-glass-inset-border bg-glass-inset-bg px-2.5 py-2 font-mono text-meta text-muted-foreground leading-relaxed">
          {prompt}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1.5" data-slot="refiner-review">
      <Node.SectionTitle>Refined prompt · editable</Node.SectionTitle>
      <Textarea
        className="nodrag nowheel min-h-32 text-xs"
        onChange={(event) => onChange?.(event.target.value)}
        value={prompt}
      />
    </div>
  );
}
