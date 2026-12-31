import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "cva";
import type * as React from "react";
import { cn } from "@/utils/cn";

export type BadgeSizes = "sm" | "md" | "lg";

const badgeVariants = cva(
  "inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-full border font-medium font-mono transition-colors [&_svg]:pointer-events-none [&_svg]:h-3 [&_svg]:w-3",
  {
    variants: {
      variant: {
        subtle: "",
        outline: "bg-transparent",
        solid: "border-transparent",
      },
      colorScheme: {
        neutral: "",
        muted: "",
        info: "",
        success: "",
        complete: "",
        warning: "",
        danger: "",
      },
      size: {
        sm: "gap-1 px-1.5 py-0 text-[0.625rem]",
        md: "gap-1 px-2.5 py-0.5 text-xs",
        lg: "gap-1.5 px-3 py-1 text-sm",
      },
    },
    compoundVariants: [
      {
        variant: "subtle",
        colorScheme: "neutral",
        class:
          "border-badge-neutral-border bg-badge-neutral-bg text-badge-neutral-text",
      },
      {
        variant: "subtle",
        colorScheme: "muted",
        class:
          "border-badge-muted-border bg-badge-muted-bg text-badge-muted-text",
      },
      {
        variant: "subtle",
        colorScheme: "info",
        class: "border-badge-info-border bg-badge-info-bg text-badge-info-text",
      },
      {
        variant: "subtle",
        colorScheme: "success",
        class:
          "border-badge-success-border bg-badge-success-bg text-badge-success-text",
      },
      {
        variant: "subtle",
        colorScheme: "complete",
        class:
          "border-badge-complete-border bg-badge-complete-bg text-badge-complete-text",
      },
      {
        variant: "subtle",
        colorScheme: "warning",
        class:
          "border-badge-warning-border bg-badge-warning-bg text-badge-warning-text",
      },
      {
        variant: "subtle",
        colorScheme: "danger",
        class:
          "border-badge-danger-border bg-badge-danger-bg text-badge-danger-text",
      },
      {
        variant: "outline",
        colorScheme: "neutral",
        class: "border-badge-neutral-border text-badge-neutral-text",
      },
      {
        variant: "outline",
        colorScheme: "muted",
        class: "border-badge-muted-border text-badge-muted-text",
      },
      {
        variant: "outline",
        colorScheme: "info",
        class: "border-badge-info-border text-badge-info-text",
      },
      {
        variant: "outline",
        colorScheme: "success",
        class: "border-badge-success-border text-badge-success-text",
      },
      {
        variant: "outline",
        colorScheme: "complete",
        class: "border-badge-complete-border text-badge-complete-text",
      },
      {
        variant: "outline",
        colorScheme: "warning",
        class: "border-badge-warning-border text-badge-warning-text",
      },
      {
        variant: "outline",
        colorScheme: "danger",
        class: "border-badge-danger-border text-badge-danger-text",
      },
      {
        variant: "solid",
        colorScheme: "neutral",
        class: "bg-badge-neutral-text text-background",
      },
      {
        variant: "solid",
        colorScheme: "muted",
        class: "bg-badge-muted-text text-background",
      },
      {
        variant: "solid",
        colorScheme: "info",
        class: "bg-badge-info-text text-background",
      },
      {
        variant: "solid",
        colorScheme: "success",
        class: "bg-badge-success-text text-background",
      },
      {
        variant: "solid",
        colorScheme: "complete",
        class: "bg-badge-complete-text text-background",
      },
      {
        variant: "solid",
        colorScheme: "warning",
        class: "bg-badge-warning-text text-background",
      },
      {
        variant: "solid",
        colorScheme: "danger",
        class: "bg-badge-danger-text text-background",
      },
    ],
    defaultVariants: {
      variant: "subtle",
      colorScheme: "neutral",
      size: "md",
    },
  }
);

export interface BadgeProps extends React.ComponentPropsWithoutRef<"span"> {
  asChild?: boolean;
  variant?: VariantProps<typeof badgeVariants>["variant"];
  colorScheme?: VariantProps<typeof badgeVariants>["colorScheme"];
  size?: BadgeSizes;
}

function Badge({
  asChild = false,
  className,
  variant,
  colorScheme,
  size,
  ...props
}: BadgeProps) {
  const Comp = asChild ? Slot : "span";

  return (
    <Comp
      className={cn(badgeVariants({ variant, colorScheme, size }), className)}
      data-slot="badge"
      {...props}
    />
  );
}

export { Badge };
