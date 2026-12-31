export type OfflineScope = {
  personId: string;
  world: string;
  storeId: string;
};

export type OfflineAdmissionMarker =
  | { kind: "preparing"; token: string }
  | { kind: "eligible"; token: string; revision: number };

export type OfflineAdmissionState =
  | {
      kind: "eligible";
      scope: OfflineScope;
      protocol: number;
      markerToken: string;
    }
  | { kind: "blocked"; reason: "setup" | "identity" | "uncertain-sign-out" }
  | { kind: "signing-out"; operationId: string; mayHaveDispatched: boolean };

export type OfflineAdmissionRecord = {
  version: 1;
  revision: number;
  retiredThroughProtocol: number | null;
  state: OfflineAdmissionState;
};

export type EligibleOfflineAdmission = OfflineAdmissionRecord & {
  state: Extract<OfflineAdmissionState, { kind: "eligible" }>;
};

export type OfflineAdmissionProbe =
  | {
      kind: "captured";
      marker: string | null;
      revision: number;
      lossEpoch: number;
      /** Present only when this capture wrote a new preparation marker. */
      preparedFrom?: string | null;
    }
  | { kind: "unsettled" }
  | { kind: "unavailable" };

export type CapturedOfflineAdmissionProbe = Extract<
  OfflineAdmissionProbe,
  { kind: "captured" }
>;

export type OfflineAdmissionRevocation = {
  markerRemoved: boolean;
  recordBlocked: boolean;
};

export type OfflineSignOutSettlement = "canceled" | "confirmed" | "uncertain";

export type OfflineSignOutOperation = {
  operationId: string;
  /** Includes an earlier dispatch that still has an uncertain outcome. */
  mayHaveDispatched: boolean;
  markDispatched(): Promise<boolean>;
  settle(result: OfflineSignOutSettlement): Promise<boolean>;
};

export type OfflineSignOutResult<T> =
  | { kind: "complete"; value: T }
  | { kind: "busy" }
  | { kind: "no-operation" }
  | { kind: "unavailable" };
