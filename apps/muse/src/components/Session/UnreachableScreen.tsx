import { Button } from "@splayflo/uikit";
import { UNREACHABLE_TEXT } from "@/session/constants";
import { SessionCard } from "./SessionCard";

export function UnreachableScreen({
  message = UNREACHABLE_TEXT,
  onRetry,
}: {
  message?: string;
  onRetry: () => void;
}) {
  return (
    <SessionCard>
      <p className="text-foreground text-sm" role="alert">
        {message}
      </p>
      <Button onClick={onRetry} type="button">
        Retry
      </Button>
    </SessionCard>
  );
}
