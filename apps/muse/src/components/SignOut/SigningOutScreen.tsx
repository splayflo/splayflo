import { Button } from "@splayflo/uikit";
import { SessionCard } from "@/components/Session/SessionCard";
import type { SignOutState } from "@/signOut/types";
import {
  CANNOT_CHECK_OFFLINE_TEXT,
  NOT_ON_SERVER_TEXT,
  SIGN_OUT_ANYWAY_LABEL,
  SIGNING_OUT_TEXT,
  STAY_SIGNED_IN_LABEL,
} from "./constants";
import { refusedFilesText } from "./refusedFilesText";

/**
 * "Signing out…" (sync spec §12): this tab's own sign-out, or another tab's
 * that parks this one (`idle` here: this tab has none of its own). At step
 * 3's stop it says why, "Some changes are not on the server yet" or "Cannot
 * check while offline", counts the refused files it would delete, and asks:
 * "Stay signed in" (first, so it takes the focus) or "Sign out anyway".
 */
export function SigningOutScreen({
  state,
  onAnswer,
}: {
  state: SignOutState;
  onAnswer: (goOn: boolean) => void;
}) {
  if (state.kind !== "stopped") {
    return (
      <SessionCard>
        <output className="text-foreground text-sm">{SIGNING_OUT_TEXT}</output>
      </SessionCard>
    );
  }
  const { found } = state;
  return (
    <SessionCard>
      <p className="text-foreground text-sm" role="alert">
        {found.checked ? NOT_ON_SERVER_TEXT : CANNOT_CHECK_OFFLINE_TEXT}
      </p>
      {found.refused > 0 ? (
        <p className="text-muted-foreground text-sm">
          {refusedFilesText(found.refused)}
        </p>
      ) : null}
      <Button onClick={() => onAnswer(false)} type="button">
        {STAY_SIGNED_IN_LABEL}
      </Button>
      <Button
        onClick={() => onAnswer(true)}
        type="button"
        variant="destructive"
      >
        {SIGN_OUT_ANYWAY_LABEL}
      </Button>
    </SessionCard>
  );
}
