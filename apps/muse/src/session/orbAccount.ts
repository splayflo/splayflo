import type { CanvasOrbAccount } from "@splayflo/uikit";
import type { MeResponse } from "@splayflo/wire";
import { accountLabel } from "./accountLabel";
import type { StoredPerson } from "./types";

type SignedInAccount = Extract<CanvasOrbAccount, { onSignOut: () => void }>;

/**
 * The orb's account row for the person this tab loaded with. None before the
 * gate has named a person, and none for the development identity, which has
 * no session to end.
 */
export function orbAccount(
  person: MeResponse | null,
  onSignOut: () => void,
  availableOffline?: boolean
): SignedInAccount | undefined;
export function orbAccount(
  person: StoredPerson,
  onSignOut: null,
  availableOffline?: boolean
): CanvasOrbAccount | undefined;
export function orbAccount(
  person: StoredPerson | MeResponse | null,
  onSignOut: (() => void) | null,
  availableOffline = false
): CanvasOrbAccount | undefined {
  if (person === null || ("development" in person && person.development)) {
    return;
  }
  const account = {
    email: accountLabel(person),
    ...(availableOffline ? { status: "Available offline on this device" } : {}),
  };
  return onSignOut === null
    ? { ...account, signOutMessage: "Reconnect to sign out" }
    : { ...account, onSignOut };
}
