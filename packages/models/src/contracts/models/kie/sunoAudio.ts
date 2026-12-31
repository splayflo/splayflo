import type {
  HostedModelContract,
  KieSunoAudioBinding,
  OperationContract,
  SettingDomain,
} from "@splayflo/models/contracts/types";

export const SUNO_MUSIC_MODEL_REF = "kie:ai-music-api/generate";
export const SUNO_SOUNDS_MODEL_REF = "kie:ai-music-api/sounds";
export const SUNO_MUSIC_OPERATION = "music-generation";
export const SUNO_SOUNDS_OPERATION = "sound-effects";
export const SUNO_AUDIO_REVIEWED_ON = "2026-12-02";
export const SUNO_AUDIO_ENGINE = "V6";

export function isSunoAudioModelRef(
  modelRef: unknown
): modelRef is typeof SUNO_MUSIC_MODEL_REF | typeof SUNO_SOUNDS_MODEL_REF {
  return (
    modelRef === SUNO_MUSIC_MODEL_REF || modelRef === SUNO_SOUNDS_MODEL_REF
  );
}

const MUSIC_TITLE = {
  type: "string",
  maximumLength: 80,
  default: { kind: "provider-default" },
  allowedOrigins: ["explicit"],
} satisfies SettingDomain;
const MUSIC_LYRICS = {
  ...MUSIC_TITLE,
  maximumLength: 5000,
} satisfies SettingDomain;
const MUSIC_DURATION = {
  type: "integer",
  minimum: 10,
  minimumScope: "provider",
  maximum: 360,
  maximumScope: "provider",
  default: { kind: "provider-default" },
  allowedOrigins: ["explicit"],
} satisfies SettingDomain;

function switchSetting(value: boolean): SettingDomain {
  return {
    type: "boolean",
    default: { kind: "value", value },
    allowedOrigins: ["explicit", "operation-default"],
  };
}

function candidate(fields: {
  binding: KieSunoAudioBinding;
  operationId: string;
  name: string;
  settings: OperationContract["settings"];
  maxLength: number;
  capture: string;
  docs: string;
  responseSha256: string;
  fingerprint: string;
}): HostedModelContract {
  const { binding, operationId } = fields;
  const modelRef = `kie:${binding.endpointId}`;
  const selectionPolicy = {
    outputs: [{ modality: "audio", defaultOperationId: operationId }],
  } satisfies HostedModelContract["selectionPolicy"];
  return {
    modelRef,
    display: { name: fields.name, vendor: "suno" },
    selectionPolicy,
    operations: [
      {
        schemaVersion: 1,
        contractId: `${modelRef}#${operationId}`,
        modelRef,
        operationId,
        revision: 1,
        fingerprint: fields.fingerprint,
        profileRefs: [],
        selectionPolicy,
        strategy: { id: "text-prompt", version: 1 },
        inputs: {},
        textPolicy: {
          kind: "prompt",
          requirement: "required",
          context: "prepend",
          composerVersion: 1,
          maxLength: fields.maxLength,
          blank: "omit",
        },
        constraints: {
          request: {
            scope: "application",
            maxBytes: { kind: "known", value: 15 * 1024 * 1024 },
          },
        },
        settings: fields.settings,
        binding,
        routePolicy: { kind: "exact-endpoint", endpointId: binding.endpointId },
        output: {
          datatype: "audio",
          decoder: { id: "kie-suno-tracks", version: 1 },
        },
        approval: {
          state: "candidate",
          reason: "Captured Kie schema and reviewed Muse scope.",
        },
        evidence: [
          {
            id: `kie-suno-${fields.capture}-openapi`,
            kind: "provider-schema",
            sourceUrl: `https://docs.kie.ai/suno-api/${fields.docs}.md`,
            observedOn: SUNO_AUDIO_REVIEWED_ON,
            responseSha256: fields.responseSha256,
            facts: {
              capture: `Kie Suno schema, ${fields.capture}, 2026-12-02`,
            },
          },
          {
            id: `kie-suno-${fields.capture}-terminal-results`,
            kind: "application-source",
            paths: [
              "evidence:7b918677c0eafafdbbaf8fb21cfc069a66712b22856be4663ae4cd6d6a4cedc6",
            ],
            facts: {
              finalFileOrigin: "https://tempfile.aiquickdraw.com",
              trackPath: "data.response.resultObject.lyricsData",
            },
          },
        ],
      },
    ],
  };
}

export const SUNO_MUSIC_CONTRACT = candidate({
  operationId: SUNO_MUSIC_OPERATION,
  name: "Suno V6 Music",
  binding: {
    codec: "kie-suno-audio-json",
    version: 1,
    endpointId: "ai-music-api/generate",
    engine: SUNO_AUDIO_ENGINE,
    roleFields: { prompt: "style" },
    settingFields: {
      title: "title",
      instrumental: "instrumental",
      lyrics: "lyrics",
      duration: "duration",
    },
    conversions: [],
  },
  settings: {
    title: MUSIC_TITLE,
    instrumental: switchSetting(true),
    lyrics: MUSIC_LYRICS,
    duration: MUSIC_DURATION,
  },
  maxLength: 1000,
  capture: "generate",
  docs: "generate-music",
  responseSha256:
    "fad913f9a8081521e2dee93766fa7960a0dd5e830c2406eb1c447d9132f5dbe1",
  fingerprint:
    "sha256:d2658b448982f992997f9d662e4df0976e76035f079fb592913db0da74737e37",
});

export const SUNO_SOUNDS_CONTRACT = candidate({
  operationId: SUNO_SOUNDS_OPERATION,
  name: "Suno V6 Sounds",
  binding: {
    codec: "kie-suno-audio-json",
    version: 1,
    endpointId: "ai-music-api/sounds",
    engine: SUNO_AUDIO_ENGINE,
    roleFields: { prompt: "prompt" },
    settingFields: { loop: "sound_loop" },
    conversions: [],
  },
  settings: { loop: switchSetting(false) },
  maxLength: 500,
  capture: "sounds",
  docs: "generate-sounds",
  responseSha256:
    "893e5d79dc73305e1d4fdfb6a2f857a8f195b238567ecd066f22b0b1e591c67c",
  fingerprint:
    "sha256:41cab8a5486f279aaa034827991242a6e03bd2ed34de48d98ba12ed21bc20f50",
});

export const SUNO_AUDIO_CONTRACTS = [SUNO_MUSIC_CONTRACT, SUNO_SOUNDS_CONTRACT];
