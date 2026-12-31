import type { RemoteVideoPort } from "@/core/llm/video/types";
import { createKieTask } from "./createKieTask";
import { prepareKieVideo } from "./prepareKieVideo";
import { readKieTask } from "./readKieTask";
import { readKieVideoResult } from "./readKieVideoResult";
import type { KieClientDeps } from "./types";

export function createKieVideoPort(deps: KieClientDeps): RemoteVideoPort {
  return {
    kind: "remote",

    async submit() {
      return {
        ok: false,
        certainty: "rejected",
        error: "Kie.ai requires a prepared video operation",
      };
    },

    async prepareSubmit(input, signal) {
      const operation = input.accepted.encoded;
      if (operation.kind !== "kie-video-json") {
        return {
          ok: false,
          error: "Wrong contract codec for Kie.ai video generation",
        };
      }
      const apiKey = deps.apiKey();
      if (!apiKey) {
        return {
          ok: false,
          error: "Kie.ai is not configured. Set KIE_API_KEY",
        };
      }
      const prepared = await prepareKieVideo(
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
            sendSignal,
            "video"
          );
        },
      };
    },

    async status(taskId, signal) {
      const task = await readKieTask(deps, taskId, signal, "video");
      return task.ok && task.status === "ready"
        ? { ok: true, status: "ready" }
        : task;
    },

    result(taskId, signal, output) {
      return readKieVideoResult(deps, taskId, signal, output);
    },
  };
}
