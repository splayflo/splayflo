import { Handle } from "@xyflow/react";
import { type ComponentProps, createContext, useContext } from "react";
import { cn } from "@/utils/cn";

export const KeyboardSocketContext = createContext(false);

export function NodeHandle({
  label,
  className,
  ...props
}: ComponentProps<typeof Handle> & { label: string }) {
  const keyboard =
    useContext(KeyboardSocketContext) && props.isConnectable !== false;
  return (
    <Handle
      {...props}
      aria-label={keyboard ? label : props["aria-label"]}
      className={cn(
        "touch-none",
        className,
        (keyboard || props.tabIndex === 0) &&
          "transition-[opacity,box-shadow] focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset motion-reduce:transition-none"
      )}
      onKeyDown={
        keyboard
          ? (event) => {
              if (event.key !== "Enter" && event.key !== " ") {
                return;
              }
              event.preventDefault();
              event.stopPropagation();
              if (event.repeat) {
                return;
              }
              const rect = event.currentTarget.getBoundingClientRect();
              // XYFlow's click-to-connect reads the position of the click to find
              // the handle under it. Keyboard activation uses the same connection.
              event.currentTarget.dispatchEvent(
                new MouseEvent("click", {
                  bubbles: true,
                  clientX: rect.x + rect.width / 2,
                  clientY: rect.y + rect.height / 2,
                })
              );
            }
          : undefined
      }
      role={keyboard ? "button" : undefined}
      tabIndex={keyboard ? 0 : props.tabIndex}
    />
  );
}
