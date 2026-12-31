import { describe, expect, test } from "bun:test";
import {
  GatewayAuthenticationError,
  type GatewayError,
  GatewayFailedDependencyError,
  GatewayForbiddenError,
  GatewayInternalServerError,
  GatewayInvalidRequestError,
  GatewayModelNotFoundError,
  GatewayRateLimitError,
  GatewayResponseError,
} from "@ai-sdk/gateway";
import {
  AISDKError,
  APICallError,
  InvalidArgumentError,
  NoImageGeneratedError,
  RetryError,
} from "ai";
import { classifyGatewayImageError } from "./classifyGatewayImageError";

function apiError(statusCode?: number): APICallError {
  return new APICallError({
    message: `status ${statusCode ?? "none"}`,
    url: "https://ai-gateway.vercel.sh/v3/ai/image-model",
    requestBodyValues: {},
    ...(statusCode === undefined ? {} : { statusCode }),
  });
}

describe("classifyGatewayImageError", () => {
  test("each gateway refusal subclass is rejected with its own status", () => {
    const refusals: readonly (readonly [GatewayError, number])[] = [
      [new GatewayInvalidRequestError(), 400],
      [new GatewayAuthenticationError(), 401],
      [new GatewayForbiddenError(), 403],
      [new GatewayModelNotFoundError(), 404],
      [new GatewayInvalidRequestError({ statusCode: 413 }), 413],
      [new GatewayInvalidRequestError({ statusCode: 415 }), 415],
      [new GatewayInvalidRequestError({ statusCode: 422 }), 422],
      [new GatewayRateLimitError(), 429],
    ];
    for (const [error, status] of refusals) {
      // The reason this branch exists: none of these is an APICallError.
      expect(APICallError.isInstance(error)).toBe(false);
      expect(classifyGatewayImageError(error)).toEqual({
        ok: false,
        certainty: "rejected",
        status,
        error: error.message,
      });
    }
  });

  test("a gateway timeout (408), conflict and server failures are unknown", () => {
    const failures: readonly (readonly [GatewayError, number])[] = [
      // GatewayTimeoutError is not exported; the gateway raises it with 408.
      [new GatewayInternalServerError({ statusCode: 408 }), 408],
      [new GatewayInternalServerError({ statusCode: 409 }), 409],
      [new GatewayFailedDependencyError(), 424],
      [new GatewayInternalServerError(), 500],
      [new GatewayResponseError(), 502],
      [new GatewayInternalServerError({ statusCode: 503 }), 503],
    ];
    for (const [error, status] of failures) {
      expect(classifyGatewayImageError(error)).toMatchObject({
        certainty: "unknown",
        status,
      });
    }
  });

  test("an APICallError is classified by its status", () => {
    for (const status of [400, 401, 403, 404, 413, 415, 422, 429]) {
      expect(classifyGatewayImageError(apiError(status))).toMatchObject({
        certainty: "rejected",
        status,
      });
    }
    for (const status of [408, 409, 500, 502, 503, 504]) {
      expect(classifyGatewayImageError(apiError(status))).toMatchObject({
        certainty: "unknown",
        status,
      });
    }
    const noStatus = classifyGatewayImageError(apiError());
    expect(noStatus.certainty).toBe("unknown");
    expect("status" in noStatus).toBe(false);
  });

  test("a local argument error is rejected", () => {
    expect(
      classifyGatewayImageError(
        new InvalidArgumentError({ parameter: "n", value: 0, message: "bad" })
      )
    ).toMatchObject({ certainty: "rejected" });
  });

  test("the chat path's wrapped authentication failure is rejected", () => {
    // What ai's wrapGatewayError throws in place of a 401, outside and inside production.
    for (const error of [
      Object.assign(new Error("Unauthenticated request to AI Gateway."), {
        name: "GatewayAuthenticationError",
      }),
      new AISDKError({ name: "GatewayError", message: "Unauthenticated." }),
    ]) {
      expect(classifyGatewayImageError(error)).toMatchObject({
        certainty: "rejected",
      });
    }
  });

  test("no image, a retry wrapper, an abort and anything unrecognised are unknown", () => {
    for (const error of [
      new NoImageGeneratedError({ responses: [] }),
      new RetryError({
        message: "exhausted",
        reason: "maxRetriesExceeded",
        errors: [],
      }),
      new DOMException("The operation was aborted.", "AbortError"),
      new Error("who knows"),
      "a string",
    ]) {
      expect(classifyGatewayImageError(error).certainty).toBe("unknown");
    }
  });

  test("a misleading message never turns a server failure into a refusal", () => {
    const misleading = new GatewayInternalServerError({
      message: "invalid request: bad model",
    });
    expect(classifyGatewayImageError(misleading).certainty).toBe("unknown");
  });
});
