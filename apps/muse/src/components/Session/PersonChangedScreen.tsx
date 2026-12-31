import { AnimatePresence, Button, ExpandBlock } from "@splayflo/uikit";
import type { MeResponse } from "@splayflo/wire";
import * as React from "react";
import { CANNOT_LIST_DATA_TEXT } from "@/components/SignOut/constants";
import { accountLabel } from "@/session/accountLabel";
import { SIGN_OUT_FAILED_TEXT } from "@/session/constants";
import type { LeaveOptions, LeaveResult, StoredPerson } from "@/session/types";
import type { CurrentSignOutResult } from "@/signOut/types";
import { PERSON_CHANGED_STAYS_TEXT } from "./constants";
import { SessionCard } from "./SessionCard";
import { showUnsavedLeaveToast } from "./showUnsavedLeaveToast";

type PersonChangedScreenProps = {
  /** Who used this browser before: the tab's person, or `muse:person` on load. */
  stored: StoredPerson;
  /** Who `GET /api/me` names now. */
  current: MeResponse;
  onContinue: (options?: LeaveOptions) => Promise<LeaveResult>;
  /**
   * Signs `current` out, forgetting their data here only when nothing of
   * theirs is unsent (sync spec §12); `unlisted`: it could not be judged.
   */
  onSignOut: (options?: LeaveOptions) => Promise<CurrentSignOutResult>;
  /** Shows that a canvas save failed; defaults to the "Leave anyway" toast. */
  onUnsaved?: (leaveAnyway: () => void) => void;
};

/**
 * Someone else signed in on this browser: carry on as them, or sign out.
 * The development identity has no sign-out (every request is the
 * development person, so signing out ends nothing), and its local data is
 * never forgotten: it is offered Continue only.
 */
export function PersonChangedScreen({
  stored,
  current,
  onContinue,
  onSignOut,
  onUnsaved = showUnsavedLeaveToast,
}: PersonChangedScreenProps) {
  const [signOutStop, setSignOutStop] = React.useState<string | null>(null);

  const signOut = async (options?: LeaveOptions) => {
    setSignOutStop(null);
    const result = await onSignOut(options);
    if (result === "failed") {
      setSignOutStop(SIGN_OUT_FAILED_TEXT);
    } else if (result === "unlisted") {
      setSignOutStop(CANNOT_LIST_DATA_TEXT);
    } else if (result === "unsaved") {
      onUnsaved(() => {
        signOut({ skipSave: true });
      });
    }
  };

  const continueAs = async (options?: LeaveOptions) => {
    if ((await onContinue(options)) === "unsaved") {
      onUnsaved(() => {
        continueAs({ skipSave: true });
      });
    }
  };

  return (
    <SessionCard>
      <p className="text-foreground text-sm">
        This browser was last used by {accountLabel(stored)}.
      </p>
      <p className="text-muted-foreground text-sm">
        {PERSON_CHANGED_STAYS_TEXT}
      </p>
      <AnimatePresence initial={false}>
        {signOutStop === null ? null : (
          <ExpandBlock key="sign-out-error">
            <p className="text-destructive text-sm" role="alert">
              {signOutStop}
            </p>
          </ExpandBlock>
        )}
      </AnimatePresence>
      <Button
        className="h-auto min-h-10 whitespace-normal break-all py-2"
        onClick={() => continueAs()}
        type="button"
      >
        Continue as {accountLabel(current)}
      </Button>
      {current.development ? null : (
        <Button onClick={() => signOut()} type="button" variant="outline">
          {signOutStop === SIGN_OUT_FAILED_TEXT ? "Retry" : "Sign out"}
        </Button>
      )}
    </SessionCard>
  );
}
