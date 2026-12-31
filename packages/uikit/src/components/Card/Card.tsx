import { cva, type VariantProps } from "cva";
import * as React from "react";
import { cn } from "@/utils/cn";

const cardRootVariants = cva(
  [
    "rounded-[0.75rem] border text-card-foreground",
    "shadow-[0_4px_24px_var(--glass-shadow)] transition-[transform,box-shadow]",
  ],
  {
    variants: {
      variant: {
        default: "border-glass-border bg-glass-bg backdrop-blur-md",
        glass:
          "border-glass-border bg-glass-bg backdrop-blur-md hover:-translate-y-0.5 hover:shadow-[0_8px_32px_var(--glass-shadow)]",
        elevated:
          "border-glass-border-strong bg-glass-bg-heavy shadow-[0_8px_32px_var(--glass-shadow)]",
        inset:
          "border-glass-inset-border bg-glass-inset-bg shadow-none backdrop-blur-none",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export type CardVariant = NonNullable<
  VariantProps<typeof cardRootVariants>["variant"]
>;

export interface CardProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof cardRootVariants> {}

const CardRoot = React.forwardRef<HTMLDivElement, CardProps>(
  ({ className, variant, ...props }, ref) => (
    <div
      className={cn(cardRootVariants({ variant }), className)}
      data-slot="card"
      ref={ref}
      {...props}
    />
  )
);

CardRoot.displayName = "Card";

const CardHeader = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    className={cn("flex flex-col gap-1.5 p-6", className)}
    data-slot="card-header"
    ref={ref}
    {...props}
  />
));

CardHeader.displayName = "CardHeader";

const CardTitle = React.forwardRef<
  HTMLHeadingElement,
  React.HTMLAttributes<HTMLHeadingElement>
>(({ className, ...props }, ref) => (
  <h3
    className={cn("text-2xl leading-none tracking-[-0.025em]", className)}
    data-slot="card-title"
    ref={ref}
    {...props}
  />
));

CardTitle.displayName = "CardTitle";

const CardDescription = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => (
  <p
    className={cn("text-muted-foreground text-sm", className)}
    data-slot="card-description"
    ref={ref}
    {...props}
  />
));

CardDescription.displayName = "CardDescription";

const CardContent = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    className={cn("p-6 pt-0", className)}
    data-slot="card-content"
    ref={ref}
    {...props}
  />
));

CardContent.displayName = "CardContent";

const CardFooter = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    className={cn("flex items-center p-6 pt-0", className)}
    data-slot="card-footer"
    ref={ref}
    {...props}
  />
));

CardFooter.displayName = "CardFooter";

const Card = Object.assign(CardRoot, {
  Header: CardHeader,
  Title: CardTitle,
  Description: CardDescription,
  Content: CardContent,
  Footer: CardFooter,
});

export {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
};
