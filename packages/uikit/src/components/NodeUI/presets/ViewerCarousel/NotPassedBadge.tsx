import { Badge } from "@/components/Badge";
import { cn } from "@/utils/cn";

/**
 * Says the slide on show is not what the node passes on (`notPassedNotice`).
 * Presentational: its host places it and moves it in and out.
 */
export function NotPassedBadge({
  children,
  className,
}: {
  children: string;
  className?: string;
}) {
  return (
    <Badge
      // The app's own type, not the badge's monospace: this is a sentence.
      className={cn("pointer-events-none font-sans", className)}
      colorScheme="warning"
      data-slot="viewer-not-passed"
      role="status"
      size="md"
      variant="subtle"
    >
      {children}
    </Badge>
  );
}
