import { useLayoutEffect, useRef } from "react";
import { Node } from "@/components/NodeUI/Node/Node";
import { Textarea } from "@/components/Textarea";
import { X } from "@/icons";
export function InstructionBubble({
  name,
  number,
  active,
  note,
  onChange,
  onClose,
}: {
  name: string;
  number: number;
  active: boolean;
  note: string;
  onChange: (note: string) => void;
  onClose: () => void;
}) {
  const field = useRef<HTMLTextAreaElement>(null);
  const placeholder = "Describe the change…";
  useLayoutEffect(() => {
    const target = field.current;
    if (active && target) {
      target.focus({ preventScroll: true });
      const end = target.value.length;
      target.setSelectionRange(end, end);
      target.scrollTop = end ? target.scrollHeight : 0;
    }
  }, [active]);
  return (
    <div
      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2 text-xs"
      inert={!active}
    >
      <div className="col-start-1 row-start-1 min-w-0 break-words pl-3 font-medium">
        <span className="mr-1 text-muted-foreground tabular-nums">
          {number} ·
        </span>
        {name}
      </div>
      <Node.Action
        aria-label="Close"
        onClick={onClose}
        tone="danger"
        type="button"
      >
        <X aria-hidden />
      </Node.Action>
      <div className="relative col-span-2 grid rounded-field border border-input/80 bg-transparent font-body text-base transition-[border-color] focus-within:border-ring/80 md:text-sm">
        {/* Keep the final line measurable, including after a trailing newline. */}
        <div
          aria-hidden="true"
          className="pointer-events-none invisible col-start-1 row-start-1 max-h-[calc(5lh+1rem)] min-w-0 overflow-clip whitespace-pre-wrap px-3 py-2 [overflow-wrap:anywhere] max-[360px]:max-h-[calc(2lh+1rem)]"
        >
          {note || placeholder}
          {"\u200b"}
        </div>
        <Textarea
          aria-label={`Instruction for ${name}`}
          className="absolute inset-0 h-full max-h-[calc(5lh+1rem)] min-h-0 min-w-0 resize-none rounded-none border-0 font-body max-[360px]:max-h-[calc(2lh+1rem)]"
          onChange={(event) => {
            if (active) {
              onChange(event.target.value);
            }
          }}
          placeholder={placeholder}
          ref={field}
          rows={1}
          value={note}
        />
      </div>
    </div>
  );
}
