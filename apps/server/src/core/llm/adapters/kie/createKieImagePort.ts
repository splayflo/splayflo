import type {
  PrepareRemoteImageSubmit,
  RemoteImagePort,
} from "@/core/llm/imageJobs/types";
import { createKieTask } from "./createKieTask";
import { prepareKieImage } from "./prepareKieImage";
import { readKieImageResult } from "./readKieImageResult";
import { readKieTask } from "./readKieTask";
import type { KieClientDeps } from "./types";

export function createKieImagePort(
  deps: KieClientDeps
): RemoteImagePort & { prepareSubmit: PrepareRemoteImageSubmit } {
  return {
    kind: "remote",

    async submit() {
      return {
        ok: false,
        certainty: "rejected",
        error: "Kie.ai requires a prepared image operation",
      };
    },

    async prepareSubmit(input, signal) {
      const operation = input.accepted.encoded;
      if (operation.kind !== "kie-image-json") {
        return {
          ok: false,
          error: "Wrong contract codec for Kie.ai image generation",
        };
      }
      const apiKey = deps.apiKey();
      if (!apiKey) {
        return {
          ok: false,
          error: "Kie.ai is not configured. Set KIE_API_KEY",
        };
      }
      const prepared = await prepareKieImage(
        deps.fetchFn,
        apiKey,
        operation,
        signal
      );
      if (!prepared.ok) {
        return prepared;
      }

      let sent = false;
      return {
        ok: true,
        async send(sendSignal) {
          if (sent) {
            return {
              ok: false,
              certainty: "unknown",
              error: "The prepared Kie.ai request was already used",
            };
          }
          sent = true;
          return await createKieTask(
            deps.fetchFn,
            apiKey,
            prepared.body,
            sendSignal
          );
        },
      };
    },

    async status(taskId, signal) {
      const result = await readKieTask(deps, taskId, signal);
      return result.ok && result.status === "ready"
        ? { ok: true, status: "ready" }
        : result;
    },

    result(taskId, signal, output) {
      return readKieImageResult(deps, taskId, signal, output);
    },
  };
}
