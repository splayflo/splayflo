import { promisifyRequest } from "idb-keyval";
import { getGenerationCommandStore } from "./getGenerationCommandStore";
import { readGenerationCommand } from "./readGenerationCommand";

/** The inputs a person can still need to send, across their retained worlds. */
export async function readGenerationAssetReferences(
  tx: IDBTransaction
): Promise<Set<string>> {
  const commands = await promisifyRequest<unknown[]>(
    getGenerationCommandStore(tx).getAll()
  );
  return new Set(
    commands.flatMap((value) => readGenerationCommand(value).assetIds)
  );
}
