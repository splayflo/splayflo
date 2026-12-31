import {
  type MeResponse,
  PERSON_CHANGED_CODE,
  PERSON_HEADER,
} from "@splayflo/wire";

export type SentRequest = {
  method: string;
  /** The path without the query. */
  path: string;
  /** The person header the request carried, or null. */
  person: string | null;
};

type Handler = (
  request: SentRequest
) => Response | null | Promise<Response | null>;

export function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/**
 * A stand-in for the server's sign-in gate that a test drives by hand.
 * `GET /api/me` names whoever is signed in. Paths under `/api/auth/` are open,
 * as on the server. Every other request answers 401 while nobody is signed
 * in, 401 `person_changed` when its person header names someone else, and
 * otherwise what `handle` returns (404 for null).
 */
export function createFakeSessionServer(
  signedIn: MeResponse | null,
  handle: Handler = () => null
) {
  let current = signedIn;
  const requests: SentRequest[] = [];
  const fetchFn = async (
    url: string,
    init?: RequestInit
  ): Promise<Response> => {
    const request: SentRequest = {
      method: init?.method ?? "GET",
      path: new URL(url).pathname,
      person: new Headers(init?.headers).get(PERSON_HEADER),
    };
    requests.push(request);
    if (request.path === "/api/me") {
      return current === null
        ? jsonResponse(401, { error: "Sign in required" })
        : jsonResponse(200, current);
    }
    if (request.path.startsWith("/api/auth/")) {
      return (
        (await handle(request)) ?? jsonResponse(404, { error: "Not found" })
      );
    }
    if (current === null) {
      return jsonResponse(401, { error: "Sign in required" });
    }
    if (request.person !== null && request.person !== current.id) {
      return jsonResponse(401, { code: PERSON_CHANGED_CODE });
    }
    return (await handle(request)) ?? jsonResponse(404, { error: "Not found" });
  };
  return {
    fetchFn,
    requests,
    signIn(person: MeResponse) {
      current = person;
    },
    signOut() {
      current = null;
    },
  };
}
