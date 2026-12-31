import type { CanvasOrbAccount } from "./CanvasOrb.types";

/**
 * Who is signed in, and the way out, in one row. The email takes the room it
 * has, up to a cap, and truncates: the menu is as wide as its widest row, so
 * without the cap a long address would widen the whole menu. Sign out sits at the end, where an action row keeps its
 * shortcut key.
 */
export function OrbAccount({
  account,
  closeMenu,
}: {
  account: CanvasOrbAccount;
  closeMenu: () => void;
}) {
  const { email, onSignOut, signOutMessage, status } = account;
  return (
    <>
      <div className="flex w-full items-center gap-[9px] rounded-[9px] px-[10px] pointer-coarse:py-0 py-[8px] text-xs">
        <span
          className="min-w-0 max-w-[220px] truncate text-muted-foreground"
          title={email}
        >
          {email}
        </span>
        {onSignOut ? (
          <button
            className="ml-auto shrink-0 rounded-[5px] px-[7px] pointer-coarse:py-3.5 py-[2px] font-semibold text-foreground hover:bg-overlay-hover"
            onClick={() => {
              closeMenu();
              onSignOut();
            }}
            type="button"
          >
            Sign out
          </button>
        ) : (
          <span className="ml-auto shrink-0 text-muted-foreground">
            {signOutMessage}
          </span>
        )}
      </div>
      {status ? (
        <output className="block px-[10px] pb-[8px] text-muted-foreground text-xs">
          {status}
        </output>
      ) : null}
    </>
  );
}
