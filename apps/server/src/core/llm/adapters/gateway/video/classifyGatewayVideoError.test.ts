import { describe, expect, test } from "bun:test";
import {
  createGateway,
  GatewayAuthenticationError,
  GatewayError,
  GatewayFailedDependencyError,
  GatewayForbiddenError,
  GatewayInternalServerError,
  GatewayInvalidRequestError,
  GatewayModelNotFoundError,
  GatewayRateLimitError,
  GatewayResponseError,
} from "@ai-sdk/gateway";
import {
  APICallError,
  InvalidArgumentError,
  InvalidPromptError,
  NoImageGeneratedError,
  NoVideoGeneratedError,
  RetryError,
  TypeValidationError,
  UnsupportedModelVersionError,
} from "ai";
import { callExperimentalGenerateVideo } from "./callExperimentalGenerateVideo";
import { classifyGatewayVideoError } from "./classifyGatewayVideoError";
import { GatewayVideoDownloadError } from "./GatewayVideoDownloadError";

function apiError(statusCode: number): APICallError {
  return new APICallError({
    message: `status ${statusCode}`,
    url: "https://ai-gateway.vercel.sh/v1/video",
    requestBodyValues: {},
    statusCode,
  });
}

/** A fetch that answers every call the same way; nothing leaves the process. */
function stubFetch(answer: () => Promise<Response>) {
  return Object.assign(() => answer(), { preconnect: () => undefined });
}

/**
 * Runs one video call through the real gateway provider and the port's own
 * SDK bridge, so the error is the one the gateway model actually throws. The
 * key is a placeholder the stub never checks.
 */
async function gatewayVideoFailure(
  answer: () => Promise<Response>
): Promise<unknown> {
  const gateway = createGateway({
    apiKey: "test-key",
    fetch: stubFetch(answer),
  });
  try {
    await callExperimentalGenerateVideo({
      model: gateway.videoModel("alibaba/wan-v2.6-t2v-flash"),
      prompt: "a cat",
      n: 1,
      maxRetries: 0,
      abortSignal: new AbortController().signal,
      download: () => Promise.reject(new Error("no video to download")),
    });
  } catch (error: unknown) {
    return error;
  }
  throw new Error("the stubbed gateway call did not fail");
}

describe("classifyGatewayVideoError", () => {
  test("a definitive 4xx from the model call is rejected", () => {
    for (const status of [400, 401, 403, 404, 413, 415, 422, 429]) {
      expect(classifyGatewayVideoError(apiError(status))).toMatchObject({
        certainty: "rejected",
        status,
      });
    }
  });

  test("a local argument error is rejected", () => {
    expect(
      classifyGatewayVideoError(
        new InvalidArgumentError({
          parameter: "duration",
          value: 99,
          message: "bad",
        })
      )
    ).toMatchObject({ certainty: "rejected" });
  });

  test("408, 409 and every 5xx are unknown", () => {
    for (const status of [408, 409, 500, 502, 503, 504]) {
      expect(classifyGatewayVideoError(apiError(status))).toMatchObject({
        certainty: "unknown",
        status,
      });
    }
  });

  test("an APICallError with no status is unknown", () => {
    const error = new APICallError({
      message: "no status",
      url: "u",
      requestBodyValues: {},
    });
    expect(classifyGatewayVideoError(error)).toMatchObject({
      certainty: "unknown",
    });
  });

  test("NoVideoGeneratedError is unknown — a model response already existed", () => {
    expect(
      classifyGatewayVideoError(new NoVideoGeneratedError({ responses: [] }))
    ).toMatchObject({ certainty: "unknown" });
  });

  test("a 400 wrapped by NoVideoGeneratedError responses stays unknown", () => {
    const wrapped = new NoVideoGeneratedError({
      responses: [{ timestamp: new Date(), modelId: "m", headers: {} }],
      cause: apiError(400),
    });
    expect(classifyGatewayVideoError(wrapped)).toMatchObject({
      certainty: "unknown",
    });
  });

  test("a download failure is always unknown — the model already returned a reference", () => {
    expect(
      classifyGatewayVideoError(
        new GatewayVideoDownloadError("the artifact exceeded the size cap")
      )
    ).toMatchObject({ certainty: "unknown" });
  });

  test("a RetryError is unknown", () => {
    expect(
      classifyGatewayVideoError(
        new RetryError({
          message: "exhausted",
          reason: "maxRetriesExceeded",
          errors: [],
        })
      )
    ).toMatchObject({ certainty: "unknown" });
  });

  test("an unrecognized cause is unknown, never rejected", () => {
    expect(classifyGatewayVideoError(new Error("who knows"))).toMatchObject({
      certainty: "unknown",
    });
    expect(classifyGatewayVideoError("a string")).toMatchObject({
      certainty: "unknown",
    });
  });

  test("classification never depends on the message text", () => {
    const misleading = apiError(500);
    misleading.message = "invalid request: bad model";
    expect(classifyGatewayVideoError(misleading)).toMatchObject({
      certainty: "unknown",
    });
  });
  test("a GatewayError with a refusal status is rejected", () => {
    const refusals = [
      new GatewayInvalidRequestError({ message: "bad", statusCode: 400 }),
      new GatewayAuthenticationError({ statusCode: 401 }),
      new GatewayForbiddenError({ statusCode: 403 }),
      new GatewayModelNotFoundError({ statusCode: 404 }),
      new GatewayInvalidRequestError({ message: "big", statusCode: 413 }),
      new GatewayInvalidRequestError({ message: "type", statusCode: 415 }),
      new GatewayInvalidRequestError({ message: "shape", statusCode: 422 }),
      new GatewayRateLimitError({ statusCode: 429 }),
    ];
    for (const error of refusals) {
      expect(classifyGatewayVideoError(error)).toMatchObject({
        certainty: "rejected",
        status: error.statusCode,
      });
    }
  });

  test("a GatewayError with any other status is unknown", () => {
    const uncertain = [
      new GatewayInvalidRequestError({ message: "conflict", statusCode: 409 }),
      new GatewayFailedDependencyError({ statusCode: 424 }),
      new GatewayInternalServerError({ statusCode: 500 }),
      new GatewayResponseError({ statusCode: 502 }),
      new GatewayInternalServerError({ statusCode: 503 }),
    ];
    for (const error of uncertain) {
      expect(classifyGatewayVideoError(error)).toMatchObject({
        certainty: "unknown",
        status: error.statusCode,
      });
    }
  });

  test("a refusal the gateway video model really throws is rejected", async () => {
    const error = await gatewayVideoFailure(async () =>
      Response.json(
        { error: { message: "bad prompt", type: "invalid_request_error" } },
        { status: 400 }
      )
    );
    expect(APICallError.isInstance(error)).toBe(false);
    expect(classifyGatewayVideoError(error)).toMatchObject({
      certainty: "rejected",
      status: 400,
    });
  });

  test("a gateway timeout, which arrives with status 408, is unknown", async () => {
    const error = await gatewayVideoFailure(async () => {
      throw Object.assign(new Error("Headers Timeout Error"), {
        code: "UND_ERR_HEADERS_TIMEOUT",
      });
    });
    expect(classifyGatewayVideoError(error)).toMatchObject({
      certainty: "unknown",
      status: 408,
    });
  });

  test("an AI SDK error raised after the call left is unknown, not rejected", () => {
    // `UnsupportedModelVersionError` has no marker of its own, so its
    // `isInstance` is true for every AI SDK error.
    for (const error of [
      new NoImageGeneratedError({ responses: [] }),
      new TypeValidationError({ value: {}, cause: new Error("bad shape") }),
    ]) {
      expect(classifyGatewayVideoError(error)).toMatchObject({
        certainty: "unknown",
      });
    }
  });

  test("a prompt refused before the call is rejected", () => {
    expect(
      classifyGatewayVideoError(
        new InvalidPromptError({ prompt: "", message: "empty" })
      )
    ).toMatchObject({ certainty: "rejected" });
  });

  test("an unsupported model version is still rejected", () => {
    expect(
      classifyGatewayVideoError(
        new UnsupportedModelVersionError({
          version: "v1",
          provider: "gateway",
          modelId: "m",
        })
      )
    ).toMatchObject({ certainty: "rejected" });
  });

  test("an auth refusal on the video path keeps its status, and is rejected", async () => {
    // generateText rewraps a gateway auth error and drops its status;
    // experimental_generateVideo does not, so this path always has one.
    const error = await gatewayVideoFailure(async () =>
      Response.json(
        { error: { message: "bad key", type: "authentication_error" } },
        { status: 401 }
      )
    );
    expect(GatewayError.isInstance(error)).toBe(true);
    expect(classifyGatewayVideoError(error)).toMatchObject({
      certainty: "rejected",
      status: 401,
    });
  });
});
