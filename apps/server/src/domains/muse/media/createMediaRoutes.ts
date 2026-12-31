import { WORLD_HEADER } from "@splayflo/sync";
import {
  MEDIA_MISSING_MAX_HASHES,
  type MediaErrorResponse,
  type MediaMissingResponse,
  type MediaUploadResponse,
} from "@splayflo/wire";
import { Elysia, t } from "elysia";
import { ROUTES } from "@/constants/routes";
import { HTTP_STATUS } from "@/constants/status";
import { checkAccess } from "@/core/auth/checkAccess";
import { requirePerson } from "@/core/auth/requestPerson";
import type { Person } from "@/core/auth/types";
import {
  MEDIA_ERROR_MESSAGES,
  MEDIA_ERROR_STATUS,
  MEDIA_HASH_PATTERN,
} from "./constants";
import { isMediaHash } from "./isMediaHash";
import type { MediaStore, StoredMediaFile } from "./types";

const MissingBodySchema = t.Object({
  hashes: t.Array(t.String({ pattern: MEDIA_HASH_PATTERN }), {
    minItems: 1,
    maxItems: MEDIA_MISSING_MAX_HASHES,
    uniqueItems: true,
  }),
});
const MissingReplySchema = t.Object({ missing: t.Array(t.String()) });

function refusal(code: MediaErrorResponse["code"]): MediaErrorResponse {
  return { code, error: MEDIA_ERROR_MESSAGES[code] };
}

/**
 * The media routes: which files the server lacks, an upload, a download.
 * Every answer is `Cache-Control: no-store`: the browser keeps its copy in
 * IndexedDB, and an HTTP cache would hold a second one, or hand one person's
 * bytes to the next person on that browser.
 *
 * Who may read is asked before any file is touched: holders come from rows,
 * `checkAccess` decides, and only the hashes the person may read reach
 * `readable` or `open`. So a hash someone else holds costs the same work as an
 * unknown one, and no answer tells the two apart.
 */
export function createMediaRoutes(deps: { media: MediaStore; world: string }) {
  const WrongWorldSchema = t.Object({
    code: t.Literal("world_mismatch"),
    world: t.String(),
  });
  const wrongWorld = (request: Request) => {
    const requested = request.headers.get(WORLD_HEADER);
    return requested !== null && requested !== deps.world;
  };
  const worldMismatch = (): { code: "world_mismatch"; world: string } => ({
    code: "world_mismatch",
    world: deps.world,
  });
  /** The readable file of a hash the person may read, or undefined. */
  async function readableFile(
    person: Person,
    hash: string
  ): Promise<StoredMediaFile | undefined> {
    const holders = await deps.media.holders([hash]);
    const holderIds = holders.get(hash) ?? [];
    if (!checkAccess(person, { kind: "media", action: "read", holderIds })) {
      return;
    }
    return deps.media.open(hash);
  }

  return (
    new Elysia({ name: "muse-media" })
      // Local hooks: they reach only the three routes below. The error hook
      // covers Elysia's own validation answer and a thrown error's 500.
      .onAfterHandle(({ set }) => {
        set.headers["cache-control"] = "no-store";
      })
      .onError(({ set }) => {
        set.headers["cache-control"] = "no-store";
      })
      .post(
        ROUTES.MUSE.MEDIA_MISSING,
        async ({ body, request, status }) => {
          const person = requirePerson(request);
          if (wrongWorld(request)) {
            return status(HTTP_STATUS.CONFLICT, worldMismatch());
          }
          const holders = await deps.media.holders(body.hashes);
          const mayRead = body.hashes.filter((hash) =>
            checkAccess(person, {
              kind: "media",
              action: "read",
              holderIds: holders.get(hash) ?? [],
            })
          );
          const readable = await deps.media.readable(mayRead);
          const reply: MediaMissingResponse = {
            missing: body.hashes.filter((hash) => !readable.has(hash)),
          };
          return reply;
        },
        {
          body: MissingBodySchema,
          response: { 200: MissingReplySchema, 409: WrongWorldSchema },
          detail: { operationId: "museMediaMissing" },
        }
      )
      .put(
        ROUTES.MUSE.MEDIA_FILE,
        async ({ params, request, server, set }) => {
          const person = requirePerson(request);
          if (wrongWorld(request)) {
            set.status = HTTP_STATUS.CONFLICT;
            return worldMismatch();
          }
          // A large upload can take longer than the default request timeout.
          // Let the client and any reverse proxy set the upload deadline.
          server?.timeout(request, 0);
          // Checked here, not by a schema, which would answer 422.
          if (!isMediaHash(params.hash) || request.body === null) {
            set.status = MEDIA_ERROR_STATUS.invalid_request;
            return refusal("invalid_request");
          }
          if (!checkAccess(person, { kind: "media", action: "upload" })) {
            set.status = MEDIA_ERROR_STATUS.forbidden;
            return refusal("forbidden");
          }
          const outcome = await deps.media.put(
            person.id,
            params.hash,
            request.body
          );
          if (!outcome.ok) {
            set.status = MEDIA_ERROR_STATUS[outcome.code];
            return refusal(outcome.code);
          }
          const reply: MediaUploadResponse = { hash: params.hash };
          return reply;
        },
        {
          // The body is the file's raw bytes, read as a stream by the store.
          parse: "none",
          detail: { operationId: "musePutMedia" },
        }
      )
      .get(
        ROUTES.MUSE.MEDIA_FILE,
        async ({ params, request, set }) => {
          const person = requirePerson(request);
          const file = isMediaHash(params.hash)
            ? await readableFile(person, params.hash)
            : undefined;
          if (file === undefined) {
            // The same answer for a malformed hash, an unknown one, one held
            // only by others, and one whose file is not readable.
            set.status = HTTP_STATUS.NOT_FOUND;
            return refusal("not_found");
          }
          set.headers["content-type"] = file.mediaType;
          set.headers["content-length"] = String(file.byteLength);
          set.headers["x-content-type-options"] = "nosniff";
          set.headers["content-security-policy"] = "sandbox";
          return Bun.file(file.path).stream();
        },
        { detail: { operationId: "museGetMedia" } }
      )
  );
}
