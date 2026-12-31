export const KIE_CREATE_URL = "https://api.kie.ai/api/v1/jobs/createTask";
export const KIE_LOOKUP_URL = "https://api.kie.ai/api/v1/jobs/recordInfo";
export const KIE_UPLOAD_URL =
  "https://kieai.redpandaai.co/api/file-stream-upload";
export const KIE_UPLOAD_ORIGIN = "https://tempfile.redpandaai.co";
export const KIE_RESULT_ORIGIN = "https://tempfile.aiquickdraw.com";

export const KIE_PREPARE_TIMEOUT_MS = 120_000;
export const KIE_CREATE_TIMEOUT_MS = 30_000;
export const KIE_ENVELOPE_MAX_BYTES = 1024 * 1024;
export const KIE_RESULT_MAX_REDIRECTS = 3;
