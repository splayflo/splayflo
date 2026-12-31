import type { AuthAttempt, MeResult } from "@/session/types";
import {
  type createOfflineAdmission,
  MUSE_OFFLINE_PROTOCOL,
} from "./createOfflineAdmission";
import type {
  CapturedOfflineAdmissionProbe,
  EligibleOfflineAdmission,
} from "./types";

type ReadinessDeps = {
  admission: Pick<ReturnType<typeof createOfflineAdmission>, "readEligible">;
  captureAuthAttempt(): AuthAttempt | null;
  storedPersonId(): string | null;
  checkShell(): Promise<boolean>;
  readLocalCopyScope(
    personId: string,
    signal: AbortSignal
  ): Promise<{ world: string; storeId: string } | null>;
};

export type OfflinePreparationDeps = ReadinessDeps & {
  admission: Pick<
    ReturnType<typeof createOfflineAdmission>,
    "captureProbe" | "commitEligible" | "isCurrentProbe" | "readEligible"
  >;
  checkIdentity(signal: AbortSignal): Promise<MeResult>;
  reportAuthLoss(attempt: AuthAttempt): void;
  onProofTransition?(
    attempt: AuthAttempt,
    before: CapturedOfflineAdmissionProbe,
    after: CapturedOfflineAdmissionProbe
  ): unknown;
};

function currentContext(deps: ReadinessDeps, signal?: AbortSignal) {
  const attempt = deps.captureAuthAttempt();
  if (!attempt) {
    return null;
  }
  const lifetime = signal
    ? AbortSignal.any([signal, attempt.signal])
    : attempt.signal;
  const isCurrent = () =>
    !lifetime.aborted &&
    deps.captureAuthAttempt() === attempt &&
    deps.storedPersonId() === attempt.personId;
  return { attempt, lifetime, isCurrent };
}

function isSameGrant(
  expected: EligibleOfflineAdmission,
  actual: EligibleOfflineAdmission | null
): actual is EligibleOfflineAdmission {
  return (
    actual?.revision === expected.revision &&
    actual.state.markerToken === expected.state.markerToken
  );
}

/** A focus/settings check of existing readiness. It performs no identity request or write. */
export async function readPreparedOfflineAdmission(
  deps: ReadinessDeps,
  signal?: AbortSignal
): Promise<EligibleOfflineAdmission | null> {
  try {
    const context = currentContext(deps, signal);
    if (!(context?.isCurrent() && (await deps.checkShell()))) {
      return null;
    }
    const {
      attempt: { personId },
      isCurrent,
      lifetime,
    } = context;
    const grant = await deps.admission.readEligible(
      MUSE_OFFLINE_PROTOCOL,
      personId
    );
    if (!(grant && isCurrent())) {
      return null;
    }
    const scope = await deps.readLocalCopyScope(personId, lifetime);
    if (
      !isCurrent() ||
      scope?.world !== grant.state.scope.world ||
      scope.storeId !== grant.state.scope.storeId
    ) {
      return null;
    }
    const current = await deps.admission.readEligible(
      MUSE_OFFLINE_PROTOCOL,
      personId
    );
    return isCurrent() && isSameGrant(grant, current) ? current : null;
  } catch {
    return null;
  }
}

/** Capture the installation proofs before a fresh identity request can authorize enrollment. */
export async function prepareOfflineAdmission(
  deps: OfflinePreparationDeps,
  signal?: AbortSignal
): Promise<EligibleOfflineAdmission | null> {
  try {
    const context = currentContext(deps, signal);
    if (
      !(
        context?.isCurrent() &&
        (await deps.checkShell()) &&
        context.isCurrent()
      )
    ) {
      return null;
    }
    const { attempt, isCurrent, lifetime } = context;
    const { personId } = attempt;
    const captured = await deps.admission.captureProbe({
      prepare: MUSE_OFFLINE_PROTOCOL,
    });
    if (captured.kind !== "captured" || !isCurrent()) {
      return null;
    }
    const { preparedFrom, ...probe } = captured;
    if (deps.onProofTransition && preparedFrom !== undefined) {
      await deps.onProofTransition(
        attempt,
        { ...probe, marker: preparedFrom },
        probe
      );
      if (!isCurrent()) {
        return null;
      }
    }
    const result = await deps.checkIdentity(lifetime);
    if (!isCurrent()) {
      return null;
    }
    if (
      result.kind === "access-denied" ||
      result.kind === "signed-out" ||
      (result.kind === "signed-in" && result.me.id !== personId)
    ) {
      deps.reportAuthLoss(attempt);
      return null;
    }
    if (
      result.kind !== "signed-in" ||
      !result.fencedSignOut ||
      result.me.development
    ) {
      return null;
    }
    const scope = await deps.readLocalCopyScope(personId, lifetime);
    if (!(scope && isCurrent() && (await deps.checkShell()) && isCurrent())) {
      return null;
    }
    const grant = await deps.admission.commitEligible(
      probe,
      { personId, world: scope.world, storeId: scope.storeId },
      MUSE_OFFLINE_PROTOCOL,
      lifetime
    );
    if (!(grant && isCurrent())) {
      return null;
    }
    if (deps.onProofTransition && probe.revision !== grant.revision) {
      const after = await deps.admission.captureProbe();
      if (
        after.kind === "captured" &&
        after.revision === grant.revision &&
        after.lossEpoch === probe.lossEpoch &&
        isSameGrant(
          grant,
          await deps.admission.readEligible(MUSE_OFFLINE_PROTOCOL, personId)
        ) &&
        (await deps.admission.isCurrentProbe(after)) &&
        isCurrent()
      ) {
        await deps.onProofTransition(attempt, probe, after);
      }
    }
    if (!(await deps.checkShell())) {
      return null;
    }
    const current = await deps.admission.readEligible(
      MUSE_OFFLINE_PROTOCOL,
      personId
    );
    return isCurrent() && isSameGrant(grant, current) ? current : null;
  } catch {
    return null;
  }
}
