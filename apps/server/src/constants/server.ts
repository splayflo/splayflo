import "../core/env";
import { resolveDatabasePath } from "@/utils/resolveDatabasePath";
import { resolveMuseMediaDir } from "@/utils/resolveMuseMediaDir";

export const DEFAULT_PORT = 3001;
export const DEFAULT_OPENAPI_PATH = "/openapi";
export const LOCAL_DEV_ORIGIN_PATTERN =
  /^https?:\/\/(localhost|127\.0\.0\.1):\d+$/;
export const DEFAULT_ALLOWED_ORIGINS = [
  "http://localhost:4321",
  "http://localhost:3000",
];

export const PORT = process.env.PORT
  ? Number.parseInt(process.env.PORT, 10)
  : DEFAULT_PORT;

export const OPENAPI_PATH = process.env.OPENAPI_PATH || DEFAULT_OPENAPI_PATH;

export const DATABASE_PATH = resolveDatabasePath();
export const MUSE_MEDIA_DIR = resolveMuseMediaDir();

/**
 * Response header set on successful mock-provider generations. Must be
 * listed in CORS `exposeHeaders` so cross-origin JavaScript (the muse UI on
 * its own origin) can read it — otherwise the browser hides it even though
 * curl/server-to-server callers see it fine.
 */
export const LLM_MOCK_HEADER = "X-Splayflo-Llm-Mock";

/**
 * The refusal a mock-only account (the smoke and agent scripts) gets for a
 * generation that is not mock, as `{ code: MOCK_ONLY_CODE, error }` with 403.
 */
export const MOCK_ONLY_MESSAGE = "This account may run mock generations only";
