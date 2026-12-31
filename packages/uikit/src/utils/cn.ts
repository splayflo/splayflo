import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

export type SemanticGroups = {
  bg?: readonly string[];
  text?: readonly string[];
  border?: readonly string[];
};

/**
 * Shared semantic tokens. Each application adds the tokens for its domain.
 */
export const KIT_SEMANTIC: SemanticGroups = {
  bg: [
    "background",
    "card",
    "popover",
    "primary",
    "secondary",
    "muted",
    "accent",
    "destructive",
    "input",
    "surface-raised",
    "surface-overlay",
    "bg-raised",
    "data-positive",
    "data-positive-muted",
    "data-negative",
    "data-negative-muted",
    "data-neutral",
    "data-warning",
    "data-warning-muted",
    "badge-neutral-bg",
    "badge-muted-bg",
    "badge-info-bg",
    "badge-success-bg",
    "badge-warning-bg",
    "badge-danger-bg",
    "glass-bg",
    "glass-bg-heavy",
    "glass-inset-bg",
    "overlay-hover",
    "overlay-scrim",
  ],
  text: [
    "foreground",
    "card-foreground",
    "popover-foreground",
    "primary-foreground",
    "secondary-foreground",
    "muted-foreground",
    "accent-foreground",
    "destructive-foreground",
    "chart-text",
    "data-positive",
    "data-positive-text",
    "data-negative",
    "data-negative-text",
    "data-neutral",
    "data-neutral-text",
    "data-warning",
    "data-warning-text",
    "badge-neutral-text",
    "badge-muted-text",
    "badge-info-text",
    "badge-success-text",
    "badge-warning-text",
    "badge-danger-text",
  ],
  border: [
    "border",
    "input",
    "ring",
    "chart-grid",
    "badge-neutral-border",
    "badge-muted-border",
    "badge-info-border",
    "badge-success-border",
    "badge-warning-border",
    "badge-danger-border",
    "glass-border",
    "glass-border-strong",
    "glass-inset-border",
  ],
};

/**
 * The `--text-*` size tokens in theme.css. tailwind-merge reads any unknown
 * `text-<name>` as a colour, so without these lists `cn("text-meta",
 * "text-[var(--accent)]")` would drop the size. cn.test.ts keeps both in step
 * with theme.css.
 *
 * KIT_TEXT_SIZES set a size only. KIT_TEXT_STYLES also set letter spacing and
 * weight, so they replace any size, leading, tracking or weight class that
 * comes before them — a component's base `tracking-wide` would otherwise win
 * over the token. A tracking or weight class placed after one still applies.
 */
export const KIT_TEXT_SIZES: readonly string[] = ["meta"];
export const KIT_TEXT_STYLES: readonly string[] = ["section"];

type KitClassGroupId =
  | "bg-semantic"
  | "text-semantic"
  | "border-semantic"
  | "text-style";

export function createCn(...extra: SemanticGroups[]) {
  const bg = [
    ...(KIT_SEMANTIC.bg ?? []),
    ...extra.flatMap((group) => group.bg ?? []),
  ];
  const text = [
    ...(KIT_SEMANTIC.text ?? []),
    ...extra.flatMap((group) => group.text ?? []),
  ];
  const border = [
    ...(KIT_SEMANTIC.border ?? []),
    ...extra.flatMap((group) => group.border ?? []),
  ];

  const twMerge = extendTailwindMerge<KitClassGroupId>({
    extend: {
      theme: { text: [...KIT_TEXT_SIZES] },
      classGroups: {
        "bg-semantic": [{ bg }],
        "text-semantic": [{ text }],
        "border-semantic": [{ border }],
        "text-style": [{ text: [...KIT_TEXT_STYLES] }],
      },
      conflictingClassGroups: {
        "bg-semantic": ["bg-semantic"],
        "text-semantic": ["text-semantic"],
        "border-semantic": ["border-semantic"],
        "text-style": ["font-size", "leading", "tracking", "font-weight"],
        "font-size": ["text-style"],
      },
    },
  });

  return (...inputs: ClassValue[]): string => twMerge(clsx(inputs));
}

export const cn = createCn();
