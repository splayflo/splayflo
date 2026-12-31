import { Button } from "@splayflo/uikit";
import type { MeResponse } from "@splayflo/wire";
import { orbAccount } from "@/session/orbAccount";
import { SIGN_OUT_LABEL } from "./constants";

/**
 * The way out on a screen that has no orb (the index route's question, "Your
 * canvases have not arrived yet" and an unreadable list): the person's email
 * and Sign out in the route's action row. Like the orb's account row, it
 * stays empty before a person is named and for the development identity,
 * which has no sign-out.
 */
export function SignOutLink({
  person,
  onSignOut,
}: {
  person: MeResponse | null;
  onSignOut: () => void;
}) {
  const account = orbAccount(person, onSignOut);
  if (account === undefined) {
    return null;
  }
  return (
    <div className="flex max-w-full items-center gap-2 pb-5 text-xs">
      <span
        className="min-w-0 max-w-[220px] truncate text-muted-foreground"
        title={account.email}
      >
        {account.email}
      </span>
      <Button
        className="h-auto shrink-0 px-0 text-xs"
        onClick={account.onSignOut}
        size="xs"
        type="button"
        variant="link"
      >
        {SIGN_OUT_LABEL}
      </Button>
    </div>
  );
}
