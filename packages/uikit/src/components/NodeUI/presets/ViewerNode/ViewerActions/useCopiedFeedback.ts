import * as React from "react";
import { COPIED_FEEDBACK_MS } from "./constants";

/**
 * The copy-then-check feedback: `copied` turns on with `flagCopied` and off
 * `COPIED_FEEDBACK_MS` later; a second copy restarts the time, and unmounting
 * clears it.
 */
export function useCopiedFeedback(): {
  copied: boolean;
  flagCopied: () => void;
} {
  const [copied, setCopied] = React.useState(false);
  const timeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(
    () => () => {
      if (timeoutRef.current !== null) {
        clearTimeout(timeoutRef.current);
      }
    },
    []
  );

  const flagCopied = React.useCallback(() => {
    setCopied(true);

    if (timeoutRef.current !== null) {
      clearTimeout(timeoutRef.current);
    }

    timeoutRef.current = setTimeout(() => setCopied(false), COPIED_FEEDBACK_MS);
  }, []);

  return { copied, flagCopied };
}
