import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
} from "react";
import { cn } from "@/utils/cn";
import { NODE_BODY_PAD_X_CLASS, NODE_BODY_PAD_X_PX } from "./Node.tokens";

const INPUT_HOVER_WIDTH_PX = 32;

type OverlayContent = {
  details?: ReactNode;
  outputValue?: string;
  /** Interactive stages reveal the input rows only by their left-hand sockets. */
  reveal?: "node" | "inputs";
};

export const ConnectionOverlayContext = createContext<OverlayContent | null>(
  null
);

/** Keep the handles mounted as a preview loads, changes or clears. A Viewer
 * passes its own section after the header. Within a preview, anchor each row
 * to the edge of the surface that owns its sockets. */
export function NodeConnectionOverlay({
  active,
  edge,
  children,
  details,
  outputValue,
  reveal = "node",
}: OverlayContent & {
  active: boolean;
  edge?: "top" | "bottom";
  children: ReactNode;
}) {
  const overlayRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const overlay = overlayRef.current;
    const stage = overlay?.parentElement;
    if (!active || reveal !== "inputs" || !overlay || !stage) {
      return;
    }

    // Observe the stage without covering its canvas or enlarging the drag handles.
    // The overlay ends at the last input row. Scale the rim strip with canvas zoom.
    const show = () => overlay.toggleAttribute("data-near", true);
    const clear = () => overlay.removeAttribute("data-near");
    const track = (event: PointerEvent) => {
      if (event.pointerType === "touch") {
        return;
      }
      if (event.target instanceof Node && overlay.contains(event.target)) {
        show();
        return;
      }
      const rect = overlay.getBoundingClientRect();
      const zoom = rect.width / overlay.offsetWidth;
      overlay.toggleAttribute(
        "data-near",
        event.clientX >= rect.left &&
          event.clientX <= rect.left + INPUT_HOVER_WIDTH_PX * zoom &&
          event.clientY >= rect.top + NODE_BODY_PAD_X_PX * zoom &&
          event.clientY <= rect.bottom
      );
    };
    // Touch doesn't reliably set :active. Only handles receive presses in
    // the overlay, and React Flow keeps ownership of the wire gesture.
    const controller = new AbortController();
    const options = { signal: controller.signal };
    overlay.addEventListener("pointerdown", show, options);
    overlay.addEventListener(
      "pointerup",
      (event) => {
        if (event.pointerType === "touch") {
          clear();
        }
      },
      options
    );
    stage.addEventListener("pointerover", track, options);
    stage.addEventListener("pointermove", track, options);
    stage.addEventListener("pointerleave", clear, options);
    stage.addEventListener("pointercancel", clear, options);
    return () => {
      controller.abort();
      clear();
    };
  }, [active, reveal]);

  return (
    <ConnectionOverlayContext.Provider
      value={active ? { details, outputValue, reveal } : null}
    >
      <div
        className={cn(
          active
            ? [
                "pointer-events-none [&_.react-flow__handle]:pointer-events-auto",
                reveal === "inputs" && "group/inputs",
                edge
                  ? [
                      "absolute inset-x-0",
                      NODE_BODY_PAD_X_CLASS,
                      edge === "top" ? "top-0 pt-4" : "bottom-0 pb-4",
                    ]
                  : "relative h-0 shrink-0 [&>section]:pt-4",
              ]
            : "contents"
        )}
        data-edge={active ? edge : undefined}
        data-slot="connection-overlay"
        ref={overlayRef}
      >
        {children ??
          (active && details ? (
            <div
              className={cn(
                "relative z-1 flex justify-end opacity-0 transition-opacity group-hover/node:opacity-100 group-has-[:focus-visible]/node:opacity-100",
                !edge && "px-4 pt-4"
              )}
            >
              {details}
            </div>
          ) : null)}
      </div>
    </ConnectionOverlayContext.Provider>
  );
}

/** Only the line fades. Sockets stay outside it at the standard row midpoint. */
export function ConnectionLine({
  label,
  value,
  details,
  output = false,
}: {
  label: ReactNode;
  value?: string;
  details?: ReactNode;
  output?: boolean;
}) {
  const overlay = useContext(ConnectionOverlayContext);
  return (
    <div
      className={cn(
        "relative z-1 flex h-(--node-row-line) w-full items-center gap-3 rounded-field bg-node-surface-opaque/90 px-3 text-left text-xs opacity-0 backdrop-blur-md transition-opacity",
        overlay?.reveal === "inputs"
          ? "group-has-[:focus-visible]/inputs:opacity-100 group-data-near/inputs:opacity-100"
          : "group-hover/node:opacity-100 group-active/node:opacity-100 group-has-[:focus-visible]/node:opacity-100",
        output && "flex-row-reverse",
        output && !value && !details && "w-fit",
        details && (output ? "pl-1.5" : "pr-1.5")
      )}
      data-slot={output ? "node-output-detail" : "node-row-wired"}
    >
      <span className="shrink-0 text-muted-foreground">{label}</span>
      {value && (
        <span
          aria-hidden
          className="h-3.5 w-px shrink-0 bg-muted-foreground/30"
        />
      )}
      {value && (
        <span
          className={cn(
            "min-w-0 flex-1 truncate text-[13px] text-foreground",
            !output && "italic"
          )}
          title={value}
        >
          {value}
        </span>
      )}
      {details}
    </div>
  );
}
