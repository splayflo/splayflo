import { Elysia } from "elysia";
import { ROUTES } from "@/constants/routes";
import { HTTP_STATUS } from "@/constants/status";
import { requirePerson } from "@/core/auth/requestPerson";
import { logEvent } from "@/core/logEvent";
import type { SyncDeps } from "@/domains/muse/sync/types";
import type { EventHub } from "../events/createEventHub";
import { encodeJobEvents } from "../events/encodeJobEvents";

/**
 * The signed-in person's job doorbells and sync events, as Server-Sent
 * Events; `open` names the server's world and sync store id. Behind the
 * gate: no session is a 401 before this runs. Bun's idle timeout (Elysia's
 * 30 s) stays on: the 10 s keep-alive keeps a live stream open, and a stream
 * whose timer died is cut, so the tab reconnects.
 */
export function createJobEventsRoute(deps: {
  hub: EventHub;
  open: Pick<SyncDeps, "world" | "storeId" | "generation">;
  pingMs?: number;
}) {
  return new Elysia().get(
    ROUTES.MUSE.EVENTS,
    ({ request, set }) => {
      const person = requirePerson(request);
      if (deps.hub.closed()) {
        set.status = HTTP_STATUS.SERVICE_UNAVAILABLE;
        return { error: "The server is shutting down" };
      }
      const body = encodeJobEvents({
        hub: deps.hub,
        person,
        open: deps.open,
        signal: request.signal,
        ...(deps.pingMs === undefined ? {} : { pingMs: deps.pingMs }),
        onEnd: (reason, jobEvents, durationMs) => {
          logEvent("INFO", `events closed ${reason}`, {
            durationMs,
            jobEvents,
          });
        },
      });
      return new Response(body, {
        status: HTTP_STATUS.OK,
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
        },
      });
    },
    { detail: { operationId: "museJobEvents" } }
  );
}
