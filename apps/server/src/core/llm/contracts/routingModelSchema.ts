import { t } from "elysia";
import { AcceptedOutputSchema } from "@/domains/muse/store/acceptedSchema";
import { ContractRefSchema } from "./submissionSchema";

const closed = { additionalProperties: false };
const unknownLimit = t.Object({ kind: t.Literal("unknown") }, closed);
const notApplicable = t.Object({ kind: t.Literal("not-applicable") }, closed);
const numberLimit = t.Union([
  unknownLimit,
  notApplicable,
  t.Object({ kind: t.Literal("known"), value: t.Number() }, closed),
]);
const dimensions = t.Object(
  {
    minWidth: t.Optional(t.Number()),
    maxWidth: t.Optional(t.Number()),
    minHeight: t.Optional(t.Number()),
    maxHeight: t.Optional(t.Number()),
  },
  closed
);
const videoScope = t.Object(
  {
    mimeTypes: t.Optional(
      t.Union([
        unknownLimit,
        notApplicable,
        t.Object(
          { kind: t.Literal("known"), value: t.Array(t.String()) },
          closed
        ),
      ])
    ),
    maxBytes: t.Optional(numberLimit),
    maxDurationMs: t.Optional(numberLimit),
    higherResolutionTargets: t.Optional(
      t.Record(t.String(), t.Integer({ minimum: 1 }))
    ),
  },
  closed
);
const imageScope = t.Object(
  {
    mimeTypes: t.Optional(
      t.Union([
        unknownLimit,
        notApplicable,
        t.Object(
          { kind: t.Literal("known"), value: t.Array(t.String()) },
          closed
        ),
      ])
    ),
    maxBytes: t.Optional(numberLimit),
    maxPixels: t.Optional(
      t.Union([
        unknownLimit,
        notApplicable,
        t.Object(
          {
            kind: t.Literal("known"),
            value: t.Integer({ minimum: 1, maximum: Number.MAX_SAFE_INTEGER }),
          },
          closed
        ),
      ])
    ),
    maxOutputDurationSeconds: t.Optional(numberLimit),
    rawDimensions: t.Optional(
      t.Union([
        unknownLimit,
        notApplicable,
        t.Object({ kind: t.Literal("known"), value: dimensions }, closed),
      ])
    ),
    alpha: t.Optional(
      t.Union([
        t.Literal("allowed"),
        t.Literal("forbidden"),
        t.Literal("unknown"),
      ])
    ),
  },
  closed
);
const selectionPolicy = t.Object(
  {
    outputs: t.Array(
      t.Object(
        {
          modality: t.Union([
            t.Literal("text"),
            t.Literal("image"),
            t.Literal("video"),
            t.Literal("model"),
            t.Literal("audio"),
          ]),
          defaultOperationId: t.String(),
          imageOperationId: t.Optional(t.String()),
          cameraOperationId: t.Optional(t.String()),
          keyframesOperationId: t.Optional(t.String()),
          referenceOperationId: t.Optional(t.String()),
          transitionOperationId: t.Optional(t.String()),
        },
        closed
      )
    ),
  },
  closed
);
const scalar = t.Union([t.String(), t.Number(), t.Boolean()]);
const scope = t.Union([
  t.Literal("provider"),
  t.Literal("host"),
  t.Literal("application"),
]);
const settingDomain = t.Object(
  {
    type: t.Union([
      t.Literal("integer"),
      t.Literal("number"),
      t.Literal("string"),
      t.Literal("boolean"),
    ]),
    minimum: t.Optional(t.Number()),
    maximum: t.Optional(t.Number()),
    maximumLength: t.Optional(t.Integer({ minimum: 1 })),
    minimumScope: t.Optional(scope),
    maximumScope: t.Optional(scope),
    values: t.Optional(t.Array(scalar)),
    default: t.Union([
      t.Object({ kind: t.Literal("provider-default") }, closed),
      t.Object({ kind: t.Literal("value"), value: scalar }, closed),
    ]),
    allowedOrigins: t.Array(
      t.Union([
        t.Literal("explicit"),
        t.Literal("operation-default"),
        t.Literal("generated"),
      ])
    ),
  },
  closed
);
const arrayInput = t.Object(
  {
    datatype: t.Literal("image"),
    shape: t.Literal("ordered-array"),
    minCount: t.Integer({ minimum: 0 }),
    maxCount: numberLimit,
    hostMaxCount: t.Optional(numberLimit),
  },
  closed
);
const frameInput = t.Object(
  {
    datatype: t.Literal("image"),
    shape: t.Literal("scalar"),
    minCount: t.Integer({ minimum: 0, maximum: 1 }),
    maxCount: t.Object(
      { kind: t.Literal("known"), value: t.Literal(1) },
      closed
    ),
  },
  closed
);
const videoConstraints = t.Object(
  {
    provider: videoScope,
    host: t.Optional(videoScope),
    application: videoScope,
  },
  closed
);
const mediaConstraints = t.Object(
  {
    provider: imageScope,
    host: t.Optional(imageScope),
    application: imageScope,
  },
  closed
);
/** Slice B's private projection: semantic fields only, ordinary OpenAPI arrays. */
export const RoutingModelSchema = t.Object(
  {
    modelRef: t.String(),
    selectionPolicy,
    operations: t.Array(
      t.Object(
        {
          modelRef: t.String(),
          operationId: t.String(),
          contract: ContractRefSchema,
          selectionPolicy,
          strategy: t.Object(
            {
              id: t.Union([
                t.Literal("single-image"),
                t.Literal("single-video"),
                t.Literal("message-content"),
                t.Literal("text-prompt"),
                t.Literal("reference-images"),
                t.Literal("reference-video"),
                t.Literal("boundary-frames"),
                t.Literal("camera-motion"),
                t.Literal("keyframes"),
              ]),
              version: t.Literal(1),
            },
            closed
          ),
          inputs: t.Object(
            {
              references: t.Optional(arrayInput),
              referenceVideos: t.Optional(
                t.Object(
                  {
                    datatype: t.Literal("video"),
                    shape: t.Literal("ordered-array"),
                    minCount: t.Literal(0),
                    maxCount: numberLimit,
                  },
                  closed
                )
              ),
              keyframes: t.Optional(arrayInput),
              firstFrame: t.Optional(frameInput),
              lastFrame: t.Optional(frameInput),
              cameraPath: t.Optional(
                t.Object(
                  {
                    datatype: t.Literal("cameraPath"),
                    shape: t.Literal("scalar"),
                    minCount: t.Literal(1),
                    maxCount: t.Object(
                      { kind: t.Literal("known"), value: t.Literal(1) },
                      closed
                    ),
                  },
                  closed
                )
              ),
              sourceVideo: t.Optional(
                t.Object(
                  {
                    datatype: t.Literal("video"),
                    shape: t.Literal("scalar"),
                    minCount: t.Literal(1),
                    maxCount: t.Object(
                      { kind: t.Literal("known"), value: t.Literal(1) },
                      closed
                    ),
                  },
                  closed
                )
              ),
              sourceImage: t.Optional(
                t.Object(
                  {
                    datatype: t.Literal("image"),
                    shape: t.Literal("scalar"),
                    minCount: t.Literal(1),
                    maxCount: t.Object(
                      { kind: t.Literal("known"), value: t.Literal(1) },
                      closed
                    ),
                  },
                  closed
                )
              ),
              messageImages: t.Optional(
                t.Object(
                  {
                    datatype: t.Literal("image"),
                    shape: t.Literal("ordered-array"),
                    minCount: t.Integer({ minimum: 0 }),
                    maxCount: numberLimit,
                  },
                  closed
                )
              ),
            },
            closed
          ),
          textPolicy: t.Union([
            t.Object(
              {
                kind: t.Literal("messages"),
                userText: t.Union([
                  t.Literal("required"),
                  t.Literal("optional"),
                ]),
                context: t.Union([
                  t.Literal("system-message"),
                  t.Literal("reject"),
                ]),
                conversation: t.Optional(
                  t.Object(
                    {
                      version: t.Literal(1),
                      caching: t.Union([
                        t.Object({ kind: t.Literal("implicit") }, closed),
                        t.Object(
                          {
                            kind: t.Literal("explicit"),
                            ttl: t.Literal("1h"),
                          },
                          closed
                        ),
                      ]),
                    },
                    closed
                  )
                ),
              },
              closed
            ),
            t.Object({ kind: t.Literal("none") }, closed),
            t.Object(
              {
                kind: t.Literal("prompt"),
                requirement: t.Union([
                  t.Literal("required"),
                  t.Literal("optional"),
                ]),
                context: t.Union([t.Literal("prepend"), t.Literal("reject")]),
                composerVersion: t.Literal(1),
                maxLength: t.Optional(t.Integer({ minimum: 1 })),
                maxUtf8Bytes: t.Optional(t.Integer({ minimum: 1 })),
                blank: t.Union([t.Literal("omit"), t.Literal("empty-string")]),
              },
              closed
            ),
          ]),
          settings: t.Record(t.String(), settingDomain),
          constraints: t.Object(
            {
              references: t.Optional(mediaConstraints),
              keyframes: t.Optional(mediaConstraints),
              firstFrame: t.Optional(mediaConstraints),
              lastFrame: t.Optional(mediaConstraints),
              cameraPath: t.Optional(
                t.Object(
                  {
                    minKeyframes: t.Number(),
                    maxKeyframes: t.Number(),
                    minTime: t.Number(),
                    maxTime: t.Number(),
                    minElevation: t.Number(),
                    maxElevation: t.Number(),
                    exclusiveMinDistance: t.Number(),
                    maxAzimuthTurns: t.Number(),
                    durationsSeconds: t.Union([
                      unknownLimit,
                      notApplicable,
                      t.Object(
                        {
                          kind: t.Literal("known"),
                          value: t.Array(t.Number()),
                        },
                        closed
                      ),
                    ]),
                  },
                  closed
                )
              ),
              sourceVideo: t.Optional(videoConstraints),
              referenceVideos: t.Optional(videoConstraints),
              sourceImage: t.Optional(
                t.Object(
                  {
                    provider: imageScope,
                    host: t.Optional(imageScope),
                    application: imageScope,
                  },
                  closed
                )
              ),
              messageImages: t.Optional(
                t.Object(
                  {
                    provider: imageScope,
                    host: t.Optional(imageScope),
                    application: imageScope,
                  },
                  closed
                )
              ),
              request: t.Object(
                { scope: t.Literal("application"), maxBytes: numberLimit },
                closed
              ),
              seed: t.Optional(
                t.Object(
                  {
                    providerRange: t.Union([
                      unknownLimit,
                      notApplicable,
                      t.Object(
                        {
                          kind: t.Literal("known"),
                          value: t.Object(
                            {
                              min: t.Optional(t.Number()),
                              max: t.Optional(t.Number()),
                            },
                            closed
                          ),
                        },
                        closed
                      ),
                    ]),
                    applicationMinimum: numberLimit,
                  },
                  closed
                )
              ),
            },
            closed
          ),
          output: AcceptedOutputSchema,
        },
        closed
      )
    ),
  },
  closed
);
