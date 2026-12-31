import { type ButtonHTMLAttributes, forwardRef } from "react";
import type { IconComponent } from "@/icons";
import { cn } from "@/utils/cn";
import { type ButtonSize, type ButtonVariant, buttonVariants } from "./Button";

const squareSize: Record<ButtonSize, string> = {
  xs: "h-7 w-7",
  sm: "h-8 w-8",
  md: "h-10 w-10",
  lg: "h-12 w-12",
  xl: "h-14 w-14",
};

const iconSizeMap: Record<ButtonSize, number> = {
  xs: 14,
  sm: 16,
  md: 18,
  lg: 22,
  xl: 26,
};

export interface IconButtonProps
  extends Omit<
    ButtonHTMLAttributes<HTMLButtonElement>,
    "aria-label" | "children"
  > {
  icon: IconComponent;
  label: string;
  "aria-label"?: string;
  loading?: boolean;
  size?: ButtonSize;
  variant?: ButtonVariant;
}

const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  (
    {
      "aria-label": ariaLabel,
      className,
      disabled,
      icon: Icon,
      label,
      loading = false,
      size = "md",
      variant = "solid",
      ...props
    },
    ref
  ) => {
    const isLoading = loading;

    return (
      <button
        aria-label={ariaLabel ?? label}
        className={cn(
          buttonVariants({ icon: true, size, variant }),
          squareSize[size],
          className
        )}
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
          <Icon aria-hidden size={iconSizeMap[size]} />
        )}
      </button>
    );
  }
);

IconButton.displayName = "IconButton";

export { IconButton };
