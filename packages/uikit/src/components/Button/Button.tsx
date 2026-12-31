import { Slot, Slottable } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "cva";
import { type ButtonHTMLAttributes, forwardRef, type ReactNode } from "react";
import type { IconComponent } from "@/icons";
import { cn } from "@/utils/cn";

/**
 * Control height per size. Exported so non-Button controls (e.g. VersionPicker)
 * sit on the same height scale instead of hardcoding their own pixel values.
 */
export const buttonHeightClasses = {
  xs: "h-7",
  sm: "h-8",
  md: "h-10",
  lg: "h-12",
  xl: "h-14",
} satisfies Record<string, string>;

export const buttonVariants = cva(
  [
    "inline-flex items-center justify-center gap-2 whitespace-nowrap",
    // Width only. Each variant names its own border colour: a transparent one
    // here would sit in a different `cn` merge group from the theme tokens
    // (`border-border`, `border-glass-border`), survive next to them, and win
    // by stylesheet order — `outline` and `glass` drew no border that way.
    "rounded-field border font-medium font-mono text-sm leading-none",
    "transition-[background-color,border-color,color,opacity]",
    "cursor-pointer select-none no-underline",
    "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
    "data-[loading=true]:pointer-events-none",
  ],
  {
    variants: {
      variant: {
        solid:
          "border-transparent bg-primary text-primary-foreground hover:bg-[var(--iris-10)]",
        surface:
          "border-transparent bg-secondary text-secondary-foreground hover:bg-[var(--iris-4)]",
        subtle:
          "border-transparent bg-accent text-foreground hover:bg-[var(--gray-3)]",
        outline: "border-border bg-transparent text-foreground hover:bg-accent",
        plain:
          "border-transparent bg-transparent text-foreground hover:bg-accent",
        link: "border-transparent bg-transparent text-primary underline underline-offset-[0.2em] hover:text-[var(--iris-10)]",
        destructive:
          "border-transparent bg-destructive text-destructive-foreground hover:bg-[var(--red-10)]",
        glass:
          "border-glass-border bg-glass-bg text-foreground backdrop-blur-md hover:border-glass-border-strong hover:bg-glass-bg-heavy",
        default:
          "border-transparent bg-primary text-primary-foreground hover:bg-[var(--iris-10)]",
        ghost:
          "border-transparent bg-transparent text-foreground hover:bg-accent",
      },
      size: {
        xs: [buttonHeightClasses.xs, "px-2.5 text-xs"],
        sm: [buttonHeightClasses.sm, "px-3 text-xs"],
        md: [buttonHeightClasses.md, "px-4 text-sm"],
        lg: [buttonHeightClasses.lg, "px-6 text-base"],
        xl: [buttonHeightClasses.xl, "px-7 text-lg"],
      },
      icon: {
        true: "shrink-0 p-0 [&_svg]:h-[1em] [&_svg]:w-[1em] [&_svg]:shrink-0 [&_svg]:overflow-visible",
      },
    },
    defaultVariants: {
      variant: "solid",
      size: "md",
    },
  }
);

export type ButtonVariant = NonNullable<
  VariantProps<typeof buttonVariants>["variant"]
>;
export type ButtonSize = NonNullable<
  VariantProps<typeof buttonVariants>["size"]
>;

const iconSizeMap: Record<ButtonSize, number> = {
  xs: 14,
  sm: 16,
  md: 16,
  lg: 18,
  xl: 20,
};

export interface ButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  asChild?: boolean;
  children?: ReactNode;
  leftIcon?: IconComponent;
  loading?: boolean;
  rightIcon?: IconComponent;
  size?: ButtonSize;
  variant?: ButtonVariant;
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      asChild = false,
      children,
      className,
      disabled,
      leftIcon: LeftIcon,
      loading = false,
      rightIcon: RightIcon,
      size = "md",
      variant = "solid",
      ...props
    },
    ref
  ) => {
    const iconSize = iconSizeMap[size];
    const isLoading = loading;
    const Comp = asChild ? Slot : "button";

    return (
      <Comp
        className={cn(buttonVariants({ size, variant }), className)}
        data-loading={isLoading ? "true" : undefined}
        data-slot="button"
        disabled={disabled || isLoading}
        ref={ref}
        {...props}
      >
        {isLoading ? (
          <span
            aria-hidden="true"
            className="inline-flex h-[1em] w-[1em] animate-spin rounded-full border-2 border-current border-r-transparent"
            data-part="spinner"
          />
        ) : (
          LeftIcon && <LeftIcon size={iconSize} />
        )}
        <Slottable>{children}</Slottable>
        {!isLoading && RightIcon && <RightIcon size={iconSize} />}
      </Comp>
    );
  }
);

Button.displayName = "Button";

export { Button };
