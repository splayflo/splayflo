import { Textarea } from "../../../Textarea";
import { Node } from "../../Node";

export type RefinerSeedFormProps = {
  seed: string;
  onSeedChange: (seed: string) => void;
  disabled?: boolean;
};

export function RefinerSeedForm({
  seed,
  onSeedChange,
  disabled,
}: RefinerSeedFormProps) {
  return (
    <div className="flex flex-col gap-1.5" data-slot="refiner-seed-form">
      <Node.SectionTitle>Rough idea</Node.SectionTitle>
      <Textarea
        className="nodrag nowheel min-h-16 font-sans text-xs"
        disabled={disabled}
        onChange={(event) => onSeedChange(event.target.value)}
        placeholder="Describe what the prompt should do…"
        value={seed}
      />
    </div>
  );
}
