import {
  $modelCatalog,
  findMuseAction,
  isRecord,
  museActionIssue,
  type NameRequest,
} from "@splayflo/flow";
import { llmMockEnabled } from "@splayflo/uikit";
import { API_BASE } from "@/components/Flow/apiBase";
import { NAME_REQUEST_MS } from "@/components/Flow/media/constants";
import { museSession } from "@/session/museSession";
import { personHeaders } from "@/session/personHeaders";
import { sendAcrossSignIn } from "@/session/sendAcrossSignIn";
import type { SessionPort } from "@/session/types";

const NAME_URL = `${API_BASE}/api/llm/name`;
type FetchFn = (url: string, init: RequestInit) => Promise<Response>;

export async function museNameAdapter(
  request: NameRequest,
  signal?: AbortSignal,
  fetchFn: FetchFn = fetch,
  session: SessionPort = museSession
): Promise<string> {
  const catalog = $modelCatalog.get();
  const action = request.imageDataUrl === undefined ? "nameText" : "nameImage";
  const reason = museActionIssue(catalog, action);
  const route = findMuseAction(catalog.models, action);
  if (reason || !route?.available) {
    throw new Error("The naming model is unavailable.");
  }
  const { modelRef, operationId, contract } = route.operation;
  const mock = llmMockEnabled();
  const body = JSON.stringify({
    ...request,
    modelRef,
    operationId,
    contract,
    ...(mock ? { mock: true } : {}),
  });
  const response = await sendAcrossSignIn({
    session,
    signal,
    send: (requestSignal) => {
      if (mock !== llmMockEnabled()) {
        throw new Error("Mock LLM changed. Request a name again.");
      }
      // The deadline covers the whole reply, body included, and starts
      // afresh for a request sent again after sign-in. Running out rejects
      // like any other failure, and the callers leave the name alone.
      const deadline = AbortSignal.timeout(NAME_REQUEST_MS);
      return fetchFn(NAME_URL, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...personHeaders(session.tabPersonId()),
        },
        body,
        signal: AbortSignal.any([requestSignal, deadline]),
      });
    },
    refused: (reply) => reply.status === 401,
  });
  if (response === null) {
    throw new DOMException("Naming stopped", "AbortError");
  }
  if (!response.ok) {
    throw new Error(`Naming failed (${response.status})`);
  }
  const payload: unknown = await response.json();
  if (!(isRecord(payload) && typeof payload.name === "string")) {
    throw new Error("Naming response did not include a name");
  }
  return payload.name;
}

museNameAdapter.route = (input: "text" | "image") => {
  const action = input === "image" ? "nameImage" : "nameText";
  const catalog = $modelCatalog.get();
  return {
    mock: llmMockEnabled(),
    reason: museActionIssue(catalog, action),
    modelRef: findMuseAction(catalog.models, action)?.operation.modelRef,
  };
};
