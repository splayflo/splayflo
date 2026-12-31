import type { FlowLeavePreparation } from "@splayflo/flow";
import type { AuthAttempt, MuseSession } from "@/session/types";
import { MUSE_SHELL_LAUNCH } from "./museShellProtocol";
import {
  commitMusePendingLaunch,
  discardMusePendingLaunch,
  type MusePendingLaunch,
} from "./museUpdateTab";
import type {
  MuseUpdateOffer,
  RegisteredMuseWorker,
} from "./registerMuseWorker";
import { requestMuseShellLaunch } from "./requestMuseShellLaunch";

export const MUSE_UPDATE_DEADLINE_MS = 45_000;

type UpdateAttempt = {
  offer: MuseUpdateOffer;
  worker: Pick<
    RegisteredMuseWorker,
    "controls" | "confirmOffer" | "isCurrentOffer"
  >;
  preparation: FlowLeavePreparation;
  session: Pick<MuseSession, "confirmReleaseHandoff">;
  auth: AuthAttempt;
  href: string;
  isCurrent: () => boolean;
  onReserveStart?: () => void;
};

const browserHandoff = {
  attemptId: (): string => window.crypto.randomUUID(),
  request: requestMuseShellLaunch,
  commit: commitMusePendingLaunch,
  discard: discardMusePendingLaunch,
  reload: () => window.location.reload(),
};

export async function launchMuseUpdate(
  {
    offer,
    worker,
    preparation,
    session,
    auth,
    href,
    isCurrent,
    onReserveStart,
  }: UpdateAttempt,
  signal: AbortSignal,
  handoff: typeof browserHandoff = browserHandoff
): Promise<void> {
  const pending: MusePendingLaunch = {
    attemptId: handoff.attemptId(),
    sourceBuildId: offer.sourceBuildId,
    targetBuildId: offer.targetBuildId,
    liveRevision: offer.liveRevision,
  };
  let prepared = false;
  let reserving = false;
  let wroteIntent = false;
  let reloading = false;
  const verify = () => {
    signal.throwIfAborted();
    if (!(isCurrent() && worker.controls(offer))) {
      throw new Error("Muse changed while preparing the update. Try again.");
    }
    if (prepared && !preparation.isCurrent()) {
      throw new Error("This canvas changed access. Try again once it opens.");
    }
    if (!(reserving || worker.isCurrentOffer(offer))) {
      throw new Error("The release changed. Wait for Muse to offer it again.");
    }
  };
  const stopped = Promise.withResolvers<never>();
  const cancel = () => stopped.reject(signal.reason);
  const run = async () => {
    verify();
    await preparation.prepare(signal);
    prepared = true;
    verify();

    const identity = await session.confirmReleaseHandoff(auth, signal);
    verify();
    if (identity.kind === "unreachable") {
      throw new Error(
        "Couldn't check your sign-in. Connect to the internet and try again."
      );
    }
    if (identity.kind !== "verified") {
      throw new Error(
        "Your sign-in changed while preparing the update. Try again."
      );
    }
    const confirmed = await worker.confirmOffer(offer, signal);
    verify();
    if (!confirmed) {
      throw new Error("Couldn't confirm this release. Try again.");
    }
    const identityCurrent = await identity.isCurrent();
    verify();
    if (!identityCurrent) {
      throw new Error(
        "Your sign-in changed while preparing the update. Try again."
      );
    }

    // The worker serializes this decision with release confirmation and
    // cache pruning. Once B is reserved, a new waiting C cannot replace it.
    reserving = true;
    onReserveStart?.();
    const reserve = await handoff.request(
      offer.controller,
      { type: MUSE_SHELL_LAUNCH, action: "reserve", ...pending },
      signal
    );
    verify();
    if (reserve?.ok !== true || reserve.buildId !== undefined) {
      throw new Error("Couldn't reserve this release. Try again.");
    }
    const identityStillCurrent = await identity.isCurrent();
    verify();
    if (!identityStillCurrent) {
      throw new Error(
        "Your sign-in changed while preparing the update. Try again."
      );
    }

    wroteIntent = true;
    if (!handoff.commit(pending, href)) {
      throw new Error("Couldn't save the update in this tab. Try again.");
    }
    verify();
    handoff.reload();
    reloading = true;
  };

  signal.throwIfAborted();
  signal.addEventListener("abort", cancel, { once: true });
  try {
    await Promise.race([run(), stopped.promise]);
  } finally {
    signal.removeEventListener("abort", cancel);
    if (!reloading) {
      if (wroteIntent) {
        handoff.discard(pending.attemptId);
      }
      if (reserving) {
        // The reserve might have committed after the client stopped waiting.
        // Cancel by exact attempt id, independently of the canceled port.
        handoff.request(offer.controller, {
          type: MUSE_SHELL_LAUNCH,
          action: "release",
          attemptId: pending.attemptId,
          outcome: "cancel",
        });
      }
    }
  }
}
