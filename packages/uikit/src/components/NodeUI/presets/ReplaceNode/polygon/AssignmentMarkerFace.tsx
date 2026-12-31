import { Check, Circle, Square, SquareCheck } from "@/icons";
import { cn } from "@/utils/cn";

export type AssignmentMarkerVariant = "capsule" | "separate" | "outline";

export function AssignmentMarkerFace({
  number,
  choosing,
  assigned,
  variant = "capsule",
}: {
  number: number;
  choosing: boolean;
  assigned: boolean;
  variant?: AssignmentMarkerVariant;
}) {
  if (!choosing) {
    return (
      <span className="pin-face pointer-events-none relative grid size-5 place-items-center rounded-full bg-(--area) font-normal text-[11.5px]/4 text-white tabular-nums transition-[width,height,font-size,background-color,color] group-data-[active=true]:size-6 group-data-[active=true]:text-[13.5px]/5 motion-reduce:transition-none">
        <span className="translate-y-[0.25px]">{number}</span>
      </span>
    );
  }

  if (variant === "outline") {
    return (
      <span
        className={cn(
          "pin-face pointer-events-none relative grid size-6 place-items-center rounded-full border-2 font-normal text-[11.5px]/4 tabular-nums transition-colors motion-reduce:transition-none",
          assigned
            ? "border-(--area) bg-(--area) text-white ring-2 ring-white ring-inset"
            : "border-muted-foreground bg-popover text-muted-foreground"
        )}
        data-assigned={assigned}
        data-marker-variant={variant}
      >
        {number}
      </span>
    );
  }

  if (variant === "separate") {
    return (
      <span
        className="pin-face pointer-events-none relative flex h-6 w-9 items-center justify-center gap-0.5"
        data-assigned={assigned}
        data-marker-variant={variant}
      >
        <span
          className={cn(
            "grid size-5 shrink-0 place-items-center rounded-full font-normal text-[11.5px]/4 text-white tabular-nums transition-colors motion-reduce:transition-none",
            assigned ? "bg-(--area)" : "bg-muted-foreground"
          )}
        >
          {number}
        </span>
        {assigned ? (
          <SquareCheck
            aria-label="Assigned to this replacement"
            className="size-3.5 shrink-0 rounded-field bg-popover text-foreground"
          />
        ) : (
          <Square className="size-3.5 shrink-0 rounded-field bg-popover text-foreground" />
        )}
      </span>
    );
  }

  return (
    <span
      className={cn(
        "pin-face pointer-events-none relative flex h-6 w-9 items-center justify-center gap-0.5 rounded-full font-normal text-[11.5px]/4 text-white tabular-nums transition-[width,height,font-size,background-color,color] motion-reduce:transition-none",
        assigned ? "bg-(--area)" : "bg-muted-foreground"
      )}
      data-assigned={assigned}
      data-marker-variant={variant}
    >
      <span>{number}</span>
      {assigned ? (
        <Check
          aria-label="Assigned to this replacement"
          className="size-3 shrink-0"
        />
      ) : (
        <Circle className="size-3 shrink-0" />
      )}
    </span>
  );
}
