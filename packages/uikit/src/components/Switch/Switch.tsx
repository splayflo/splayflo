import * as SwitchPrimitive from "@radix-ui/react-switch";
import { cva, type VariantProps } from "cva";
import type * as React from "react";
import { forwardRef } from "react";
import { cn } from "@/utils/cn";

const switchRootVariants = cva(
  [
    "inline-flex shrink-0 items-center rounded-full border border-transparent px-px outline-none",
    "cursor-pointer transition-all",
    "focus-visible:border-ring focus-visible:outline-[3px] focus-visible:outline-ring focus-visible:outline-offset-0",
    "disabled:cursor-not-allowed disabled:opacity-50",
    "data-[state=checked]:bg-primary data-[state=unchecked]:bg-input",
  ],
  {
    variants: {
      size: {
        default: "h-5 w-9",
        sm: "h-3.5 w-6",
      },
    },
    defaultVariants: {
      size: "default",
    },
  }
);

const switchThumbVariants = cva(
  [
    "pointer-events-none block rounded-full bg-background transition-transform",
    "data-[state=checked]:translate-x-full data-[state=unchecked]:translate-x-0",
  ],
  {
    variants: {
      size: {
        default: "h-4 w-4",
        sm: "h-2.5 w-2.5",
      },
    },
    defaultVariants: {
      size: "default",
    },
  }
);

type SwitchSize = NonNullable<VariantProps<typeof switchRootVariants>["size"]>;

export interface SwitchProps
  extends React.ComponentProps<typeof SwitchPrimitive.Root> {
  size?: SwitchSize;
}

const Switch = forwardRef<
  React.ElementRef<typeof SwitchPrimitive.Root>,
  SwitchProps
>(({ className, size = "default", ...props }, ref) => (
  <SwitchPrimitive.Root
    className={cn(switchRootVariants({ size }), className)}
    data-size={size}
    data-slot="switch"
    ref={ref}
    {...props}
  >
    <SwitchPrimitive.Thumb
      className={switchThumbVariants({ size })}
      data-slot="switch-thumb"
    />
  </SwitchPrimitive.Root>
));

Switch.displayName = "Switch";

export { Switch };
