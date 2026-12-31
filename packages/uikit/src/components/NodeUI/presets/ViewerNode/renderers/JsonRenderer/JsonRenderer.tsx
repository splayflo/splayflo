import * as React from "react";
import { cn } from "@/utils/cn";
import { useViewerDensity } from "../../ViewerDensityContext";
import type { ViewerRendererProps } from "../../ViewerNode.types";
import { ViewerStateContext } from "../../ViewerStateContext";

const EXPANDED_BAG_KEY = "json-expanded-paths";

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readStoredPaths(bag: Map<string, unknown> | null): Set<string> {
  const stored = bag?.get(EXPANDED_BAG_KEY);

  if (stored instanceof Set) {
    const restored = new Set<string>();

    for (const entry of stored) {
      if (typeof entry === "string") {
        restored.add(entry);
      }
    }

    return restored;
  }

  return new Set<string>([""]);
}

function buildChildPath(
  parentPath: string,
  key: string,
  parentIsArray: boolean
): string {
  const segment = encodeURIComponent(key);
  const kind = parentIsArray ? "index" : "key";
  return `${parentPath}/${kind}:${segment}`;
}

function PrimitiveValue({ value }: { value: unknown }) {
  if (typeof value === "string") {
    return <span className="text-emerald-300">{JSON.stringify(value)}</span>;
  }

  if (typeof value === "number") {
    return <span className="text-amber-300">{String(value)}</span>;
  }

  if (typeof value === "boolean") {
    return <span className="text-violet-300">{String(value)}</span>;
  }

  if (value === null) {
    return <span className="text-slate-300">null</span>;
  }

  return <span className="text-muted-foreground">{String(value)}</span>;
}

function JsonBranch({
  value,
  path,
  label,
  expanded,
  onToggle,
}: {
  value: unknown;
  path: string;
  label: string | null;
  expanded: ReadonlySet<string>;
  onToggle: (path: string) => void;
}) {
  const isArray = Array.isArray(value);
  const isObject = isPlainObject(value);

  if (!(isArray || isObject)) {
    return (
      <div className="flex gap-1.5">
        {label === null ? null : <span className="text-sky-300">{label}</span>}
        <PrimitiveValue value={value} />
      </div>
    );
  }

  const entries: readonly [string, unknown][] = isArray
    ? value.map((item, index): [string, unknown] => [String(index), item])
    : Object.entries(value);
  const isExpanded = expanded.has(path);
  const summary = isArray
    ? `[…] ${entries.length} items`
    : `{…} ${entries.length} keys`;

  return (
    <div>
      <button
        className="flex cursor-pointer gap-1.5 text-left hover:brightness-125"
        onClick={() => onToggle(path)}
        type="button"
      >
        {label === null ? null : <span className="text-sky-300">{label}</span>}
        <span className="text-muted-foreground">
          {isExpanded ? (isArray ? "[" : "{") : summary}
        </span>
      </button>
      {isExpanded ? (
        <>
          <ul className="ml-1.5 border-glass-inset-border border-l pl-3">
            {entries.map(([key, child]) => (
              <li key={key}>
                <JsonBranch
                  expanded={expanded}
                  label={key}
                  onToggle={onToggle}
                  path={buildChildPath(path, key, isArray)}
                  value={child}
                />
              </li>
            ))}
          </ul>
          <span className="text-muted-foreground">{isArray ? "]" : "}"}</span>
        </>
      ) : null}
    </div>
  );
}

export function JsonRenderer({ value }: ViewerRendererProps) {
  const bag = React.useContext(ViewerStateContext);
  const density = useViewerDensity();
  const [expanded, setExpanded] = React.useState<ReadonlySet<string>>(() =>
    readStoredPaths(bag)
  );

  const handleToggle = React.useCallback(
    (path: string) => {
      setExpanded((previous) => {
        const next = new Set(previous);

        if (next.has(path)) {
          next.delete(path);
        } else {
          next.add(path);
        }

        bag?.set(EXPANDED_BAG_KEY, next);
        return next;
      });
    },
    [bag]
  );

  return (
    <div
      className={cn(
        "font-mono",
        density === "expanded" ? "text-sm leading-6" : "text-xs leading-5"
      )}
      data-slot="viewer-json"
    >
      <JsonBranch
        expanded={expanded}
        label={null}
        onToggle={handleToggle}
        path=""
        value={value}
      />
    </div>
  );
}
