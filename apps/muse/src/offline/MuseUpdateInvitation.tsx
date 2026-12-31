import { Button, MOTION_PATTERNS, useMotionReduced } from "@splayflo/uikit";
import { LoaderCircle } from "@splayflo/uikit/icons";
import { AnimatePresence, motion, useIsPresent } from "motion/react";

type InvitationProps = {
  visible: boolean;
  suppressed: boolean;
  busy: boolean;
  failure: string | null;
  update(): void;
  later(): void;
  cancel(): void;
};

function UpdatePanel({
  busy,
  failure,
  update,
  later,
  cancel,
}: Omit<InvitationProps, "visible" | "suppressed">) {
  const reduced = useMotionReduced();
  const present = useIsPresent();
  // Leave 68px on each side for the 20px canvas inset, up to 38px of
  // corner controls, and a 10px gap.
  return (
    <motion.section
      {...MOTION_PATTERNS.popover}
      aria-hidden={!present || undefined}
      aria-label="Muse update"
      className="absolute bottom-5 left-1/2 z-[12] flex w-max max-w-[calc(100%-136px)] -translate-x-1/2 flex-col gap-2 rounded-xl border border-glass-border-strong bg-glass-bg-heavy px-3 py-2 text-foreground shadow-glass backdrop-blur-md"
      inert={!present}
      initial={reduced ? false : MOTION_PATTERNS.popover.initial}
    >
      <p className="flex items-center gap-2 font-medium text-sm">
        {busy ? (
          <>
            <LoaderCircle aria-hidden className="size-4 animate-spin" />
            Updating Muse…
          </>
        ) : (
          "Muse update available"
        )}
      </p>
      {failure ? (
        <p className="max-w-72 text-muted-foreground text-sm">{failure}</p>
      ) : null}
      <div className="flex flex-wrap items-center justify-center gap-1">
        {busy ? null : (
          <Button onClick={later} size="xs" type="button" variant="ghost">
            Later
          </Button>
        )}
        <Button
          onClick={busy ? cancel : update}
          size="xs"
          type="button"
          variant={busy ? "ghost" : "solid"}
        >
          {busy ? "Cancel" : failure ? "Try again" : "Update"}
        </Button>
      </div>
    </motion.section>
  );
}

export function MuseUpdateInvitation({
  visible,
  suppressed,
  ...panel
}: InvitationProps) {
  const { busy, failure } = panel;
  return (
    <>
      <output aria-live="polite" className="sr-only">
        {visible
          ? busy
            ? "Updating Muse…"
            : (failure ?? "Muse update available")
          : ""}
      </output>
      {suppressed ? null : (
        <AnimatePresence>
          {visible ? <UpdatePanel key="muse-update" {...panel} /> : null}
        </AnimatePresence>
      )}
    </>
  );
}
