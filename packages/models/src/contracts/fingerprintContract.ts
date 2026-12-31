import { canonicalizeJson } from "./canonicalizeJson";
import { executableDescriptor } from "./executableDescriptor";
import { normalizeContractSets } from "./normalizeContractSets";
import type { OperationContract } from "./types";

export async function fingerprintContract(
  contract: OperationContract
): Promise<string> {
  const descriptor = executableDescriptor(normalizeContractSets(contract));
  const bytes = new TextEncoder().encode(canonicalizeJson(descriptor));
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return `sha256:${Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}
