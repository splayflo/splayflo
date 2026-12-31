import { unwrapSchema } from "@elysiajs/openapi/openapi";
import {
  formatModelRef,
  HOST_IDS,
  type HostId,
  type LlmModality,
  MODEL_CATALOG_VERSION,
  type ModelSummary,
  resolveCatalogAccess,
} from "@splayflo/models";
import { isSunoAudioModelRef } from "@splayflo/models/contracts/models/kie/sunoAudio";
import {
  GENERATION_OUTBOX_CAPABILITY,
  type GenerationCapability,
  SUNO_AUDIO_CAPABILITY,
  SUNO_AUDIO_HEADER,
} from "@splayflo/wire";
import { Elysia, t } from "elysia";
import { ROUTES } from "@/constants/routes";
import { HTTP_STATUS } from "@/constants/status";
import { getRequestPerson } from "@/core/auth/requestPerson";
import { sunoAudioCanRun } from "@/core/llm/adapters/kie/sunoAudioOrigins";
import { catalogGrant } from "@/core/llm/contracts/catalogGrant";
import { museActionCatalog } from "@/core/llm/contracts/museActionPolicy";
import { museInitialModel } from "@/core/llm/contracts/museInitialModel";
import { RoutingModelSchema } from "@/core/llm/contracts/routingModelSchema";
import { isHostConfigured } from "@/core/llm/isHostConfigured";
import {
  defaultHostId,
  getActiveProvider,
  type ProviderId,
} from "@/core/llm/provider";
import { providerIdForHost } from "@/core/llm/providerIdForHost";
import { getErrorMessage } from "@/utils/getErrorMessage";
import { getModelCatalog } from "../catalog/modelCatalogCache";
import { operationAvailability } from "../catalog/operationAvailability";

const HostIdSchema = t.Union([
  t.Literal("vercel"),
  t.Literal("openrouter"),
  t.Literal("fal"),
  t.Literal("anthropic"),
  t.Literal("kie"),
]);

const CapabilitySourceSchema = t.Union([
  t.Literal("catalog"),
  t.Literal("probe"),
  t.Literal("docs"),
  t.Literal("default"),
]);

const ModelCapabilitiesSchema = t.Object({
  path: t.Union([
    t.Literal("chat"),
    t.Literal("image"),
    t.Literal("video"),
    t.Literal("audio"),
    t.Literal("model"),
  ]),
  acceptsImageInput: t.Boolean(),
  verifiedMaxInputImages: t.Optional(t.Number()),
  supportsMask: t.Boolean(),
  settings: t.Array(t.String()),
  aspectRatios: t.Optional(t.Array(t.String())),
  imageSizes: t.Optional(t.Array(t.String())),
  outputFormats: t.Optional(t.Array(t.String())),
  qualities: t.Optional(t.Array(t.String())),
  video: t.Optional(
    t.Object({
      operations: t.Array(t.String()),
      resolutions: t.Array(t.String()),
      aspectRatios: t.Array(t.String()),
      durationsSeconds: t.Array(t.Number()),
      cameraDurationsSeconds: t.Optional(t.Array(t.Number())),
      generatesAudio: t.Optional(t.Boolean()),
      promptExpansionModes: t.Optional(t.Array(t.String())),
      settings: t.Array(t.String()),
    })
  ),
  seedRange: t.Optional(t.Object({ min: t.Number(), max: t.Number() })),
  imageInputSource: CapabilitySourceSchema,
  settingsSource: CapabilitySourceSchema,
});

const OperationSummarySchema = t.Object({
  operationId: t.String(),
  contract: t.Object({
    contractId: t.String(),
    revision: t.Integer(),
    fingerprint: t.String(),
  }),
  outputModality: t.Union([
    t.Literal("text"),
    t.Literal("image"),
    t.Literal("video"),
    t.Literal("audio"),
    t.Literal("model"),
  ]),
  recommended: t.Boolean(),
  museActions: t.Optional(
    t.Object({
      nameText: t.Optional(t.Boolean()),
      nameImage: t.Optional(t.Boolean()),
      findObjects: t.Optional(t.Boolean()),
      replace: t.Optional(
        t.Union([t.Literal("default"), t.Literal("eligible")])
      ),
    })
  ),
  availability: t.Union([
    t.Object({ state: t.Literal("available") }),
    t.Object({
      state: t.Literal("unavailable"),
      reason: t.Union([
        t.Literal("host-unconfigured"),
        t.Literal("person-denied"),
        t.Literal("route-unavailable"),
      ]),
    }),
  ]),
});

const ModelSummarySchema = t.Object({
  id: t.String(),
  name: t.String(),
  provider: t.String(),
  host: HostIdSchema,
  outputModality: t.Union([
    t.Literal("text"),
    t.Literal("image"),
    t.Literal("video"),
    t.Literal("audio"),
    t.Literal("model"),
  ]),
  inputModalities: t.Array(t.String()),
  contextLength: t.Number(),
  promptPrice: t.Number(),
  completionPrice: t.Number(),
  imagePrice: t.Number(),
  createdAt: t.Number(),
  supportsReasoning: t.Boolean(),
  capabilities: ModelCapabilitiesSchema,
  operationProjection: t.Optional(RoutingModelSchema),
  operationSummaries: t.Optional(t.Array(OperationSummarySchema)),
});

const ModelsQuerySchema = t.Object({
  mock: t.Optional(t.Literal("true")),
  outputModality: t.Optional(
    t.Union([
      t.Literal("text"),
      t.Literal("image"),
      t.Literal("video"),
      t.Literal("audio"),
      t.Literal("model"),
    ])
  ),
});

const ActionStatusSchema = t.Union([
  t.Literal("configured"),
  t.Literal("off"),
  t.Literal("invalid"),
]);
const ModelsOkResponseSchema = t.Object({
  initialModel: t.Optional(t.String()),
  initialChatModel: t.Optional(t.String()),
  providerMode: t.Union([
    t.Literal("mock-only"),
    t.Literal("unconfigured"),
    t.Literal("configured"),
  ]),
  museActionStatus: t.Object({
    nameText: ActionStatusSchema,
    nameImage: ActionStatusSchema,
    findObjects: ActionStatusSchema,
    replace: ActionStatusSchema,
  }),
  models: t.Array(ModelSummarySchema),
  fetchedAt: t.Number(),
  stale: t.Boolean(),
  catalogVersion: t.Number(),
  defaultHost: HostIdSchema,
  hosts: t.Array(
    t.Object({
      id: HostIdSchema,
      stale: t.Boolean(),
      error: t.Optional(t.String()),
    })
  ),
});

const ModelsErrorResponseSchema = t.Object({
  error: t.String(),
});

export function copyModelForResponse(model: ModelSummary) {
  const {
    aspectRatios,
    imageSizes,
    outputFormats,
    qualities,
    seedRange,
    settings,
    video,
    ...capabilityRest
  } = model.capabilities;
  return {
    ...model,
    inputModalities: [...model.inputModalities],
    capabilities: {
      ...capabilityRest,
      settings: [...settings],
      ...(aspectRatios === undefined
        ? {}
        : { aspectRatios: [...aspectRatios] }),
      ...(imageSizes === undefined ? {} : { imageSizes: [...imageSizes] }),
      ...(outputFormats === undefined
        ? {}
        : { outputFormats: [...outputFormats] }),
      ...(qualities === undefined ? {} : { qualities: [...qualities] }),
      ...(seedRange === undefined ? {} : { seedRange: { ...seedRange } }),
      ...(video === undefined
        ? {}
        : {
            video: {
              ...video,
              operations: [...video.operations],
              resolutions: [...video.resolutions],
              aspectRatios: [...video.aspectRatios],
              durationsSeconds: [...video.durationsSeconds],
              cameraDurationsSeconds:
                video.cameraDurationsSeconds === undefined
                  ? undefined
                  : [...video.cameraDurationsSeconds],
              settings: [...video.settings],
            },
          }),
    },
  };
}

export function createLlmModelsRoute(generation?: GenerationCapability) {
  return new Elysia({
    prefix: ROUTES.LLM.PREFIX,
  }).get(
    ROUTES.LLM.MODELS,
    async ({ query, set, request }) => {
      const outputModality: LlmModality = query.outputModality ?? "text";
      set.headers["Cache-Control"] = "private, no-store";
      const mockMode = getActiveProvider().id === "mock";
      const sources: readonly { host: HostId; providerId: ProviderId }[] =
        mockMode
          ? [{ host: "vercel", providerId: "mock" }]
          : HOST_IDS.filter(isHostConfigured).map((host) => ({
              host,
              providerId: providerIdForHost(host),
            }));

      const person = getRequestPerson(request) ?? undefined;
      const requestMock = query.mock === "true";
      const grant = await catalogGrant();
      const discovered: ModelSummary[] = [];
      const hosts: { id: HostId; stale: boolean; error?: string }[] = [];
      let fetchedAt = Number.POSITIVE_INFINITY;

      // Discovery is inventory only: it supplies display facts, never access.
      for (const source of sources) {
        try {
          const catalog = await getModelCatalog(
            source.providerId,
            outputModality
          );
          fetchedAt = Math.min(fetchedAt, catalog.fetchedAt);
          hosts.push({ id: source.host, stale: catalog.stale });
          for (const model of catalog.models) {
            discovered.push({
              ...model,
              id: formatModelRef(source.host, model.id),
              host: source.host,
            });
          }
        } catch (error: unknown) {
          hosts.push({
            id: source.host,
            stale: true,
            error: getErrorMessage(error),
          });
        }
      }

      const actions = museActionCatalog(grant.registry, defaultHostId());
      const models = resolveCatalogAccess({
        models: [...discovered, ...grant.fallback].filter(
          ({ id }) =>
            !isSunoAudioModelRef(id) ||
            (generation?.mode === "server" &&
              generation.minimumOutboxCapability ===
                GENERATION_OUTBOX_CAPABILITY &&
              request.headers.get(SUNO_AUDIO_HEADER) ===
                SUNO_AUDIO_CAPABILITY &&
              sunoAudioCanRun(id, requestMock))
        ),
        registry: grant.registry,
        modality: outputModality,
        availability: (model) =>
          operationAvailability({
            host: model.host,
            mock: requestMock,
            person,
            route: mockMode ? { ok: true, provider: "mock" } : undefined,
          }),
      })
        .map(actions.annotate)
        .map(copyModelForResponse);

      if (
        sources.length > 0 &&
        models.length === 0 &&
        hosts.every((host) => host.error !== undefined)
      ) {
        set.status = HTTP_STATUS.BAD_GATEWAY;
        return {
          error: hosts.map((host) => `${host.id}: ${host.error}`).join("; "),
        };
      }
      // An approved row from a host nobody asked is served from checked-in facts
      // and says why it cannot run in its availability. An unconfigured host is
      // a state of the deployment, not a failed fetch, so it neither joins the
      // host list nor makes the whole catalog stale.
      // In particular, never advertise a Suno default to a client that
      // cannot use the protected audio workflow.
      const offered = (ref: string) =>
        models.some((model) => model.id === ref) ? ref : undefined;
      return {
        models,
        initialModel:
          outputModality === "model"
            ? undefined
            : offered(museInitialModel(outputModality)),
        initialChatModel:
          outputModality === "text"
            ? offered(museInitialModel("chat"))
            : undefined,
        // Discovery can list models even with no live provider.
        providerMode: mockMode
          ? "mock-only"
          : sources.length === 0
            ? "unconfigured"
            : "configured",
        museActionStatus: actions.status,
        fetchedAt: Number.isFinite(fetchedAt) ? fetchedAt : Date.now(),
        stale: hosts.some((host) => host.stale),
        catalogVersion: MODEL_CATALOG_VERSION,
        defaultHost: defaultHostId(),
        hosts,
      };
    },
    {
      query: ModelsQuerySchema,
      detail: {
        operationId: "llmModels",
        responses: {
          "200": {
            description: "Model catalog",
            content: {
              "application/json": {
                schema: unwrapSchema(ModelsOkResponseSchema, {}),
              },
            },
          },
          "502": {
            description: "Catalog unavailable",
            content: {
              "application/json": {
                schema: unwrapSchema(ModelsErrorResponseSchema, {}),
              },
            },
          },
        },
      },
    }
  );
}

export const llmModelsRoute = createLlmModelsRoute();
