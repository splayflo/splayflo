import { cn } from "@/utils/cn";
import { useViewerDensity } from "../ViewerDensityContext";
import type { ViewerRendererProps } from "../ViewerNode.types";

function isJsonLikeObject(value: unknown): value is object {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);
  return prototype === null || prototype === Object.prototype;
}

function formatTextValue(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }

  if (
    value === null ||
    value === undefined ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    typeof value === "bigint" ||
    typeof value === "symbol"
  ) {
    return String(value);
  }

  if (typeof value === "function") {
    return "[function]";
  }

  if (Array.isArray(value) || isJsonLikeObject(value)) {
    const seen = new WeakSet<object>();

    try {
      const serialized = JSON.stringify(value, (_key, current) => {
        if (typeof current === "bigint" || typeof current === "symbol") {
          return String(current);
        }

        if (typeof current === "function") {
          return "[function]";
        }

        if (typeof current === "object" && current !== null) {
          if (seen.has(current)) {
            return "[circular]";
          }

          seen.add(current);
        }

        return current;
      });

      return serialized ?? Object.prototype.toString.call(value);
    } catch {
      return "[unserializable value]";
    }
  }

  return String(value);
}

export function TextRenderer({ value }: ViewerRendererProps) {
  const text = formatTextValue(value);
  const density = useViewerDensity();

  return (
    <pre
      className={cn(
        "wrap-anywhere whitespace-pre-wrap font-mono text-foreground",
        density === "expanded" ? "text-sm leading-6" : "text-xs"
      )}
      data-slot="viewer-text"
    >
      {text}
    </pre>
  );
}
