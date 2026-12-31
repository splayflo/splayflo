import { Button } from "@splayflo/uikit";
import * as React from "react";
import { SIGN_IN_FAILED_TEXT } from "@/session/constants";
import { signInErrorText } from "@/session/signInErrorText";
import type { LeaveOptions, LeaveResult } from "@/session/types";
import { SessionCard } from "./SessionCard";
import { showUnsavedLeaveToast } from "./showUnsavedLeaveToast";

type SignedOutScreenProps = {
  /** Better Auth's `?error=` code from the address, or null. */
  error: string | null;
  onSignIn: (options?: LeaveOptions) => Promise<LeaveResult>;
  /** Shows that a canvas save failed; defaults to the "Leave anyway" toast. */
  onUnsaved?: (leaveAnyway: () => void) => void;
};

/** Muse's name, one "Sign in with Google" button, and why the last try failed. */
export function SignedOutScreen({
  error,
  onSignIn,
  onUnsaved = showUnsavedLeaveToast,
}: SignedOutScreenProps) {
  const [failed, setFailed] = React.useState(false);
  const message = failed
    ? SIGN_IN_FAILED_TEXT
    : error === null
      ? null
      : signInErrorText(error);

  const signIn = async (options?: LeaveOptions) => {
    setFailed(false);
    const result = await onSignIn(options);
    if (result === "failed") {
      setFailed(true);
    } else if (result === "unsaved") {
      onUnsaved(() => {
        signIn({ skipSave: true });
      });
    }
  };

  return (
    <SessionCard>
      {message === null ? null : (
        <p className="text-destructive text-sm" role="alert">
          {message}
        </p>
      )}
      <Button onClick={() => signIn()} type="button">
        Sign in with Google
      </Button>
    </SessionCard>
  );
}
