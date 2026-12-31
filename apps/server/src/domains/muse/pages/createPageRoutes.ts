import {
  type PageErrorCode,
  type PageErrorResponse,
  type PageResponse,
  PUBLIC_PAGES_PATH,
  type PublishPageResponse,
} from "@splayflo/wire";
import { Elysia } from "elysia";
import { ROUTES } from "@/constants/routes";
import { HTTP_STATUS } from "@/constants/status";
import { checkAccess } from "@/core/auth/checkAccess";
import { requirePerson } from "@/core/auth/requestPerson";
import type { Person } from "@/core/auth/types";
import { isMediaHash } from "@/domains/muse/media/isMediaHash";
import type { MediaStore } from "@/domains/muse/media/types";
import {
  PAGE_ERROR_MESSAGES,
  PAGE_ERROR_STATUS,
  PAGE_FILE_TYPES,
  PAGE_MEDIA_CACHE_CONTROL,
  PAGE_ROBOTS,
} from "./constants";
import { isPageId } from "./isPageId";
import { readPublishPageRequest } from "./readPublishPageRequest";
import type { PageStore } from "./types";

/** The part of Elysia's `set` a refusal writes. */
type RefusalSet = { status?: number | string };

function refuse(set: RefusalSet, code: PageErrorCode): PageErrorResponse {
  set.status = PAGE_ERROR_STATUS[code];
  return { code, error: PAGE_ERROR_MESSAGES[code] };
}

/** The JSON body, or undefined when it is not JSON. */
async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return;
  }
}

const mediaPath = (id: string, hash: string): string =>
  `${PUBLIC_PAGES_PATH}${id}/media/${hash}`;

/**
 * The page routes. Publish and unpublish are the owner's, behind the gate;
 * the page and its two files are open (the gate's `/api/pages/` branch), so
 * they never learn who asks. Params and bodies are checked by hand: a bad
 * request is one 400, never Elysia's 422.
 *
 * Everything but a page's file is `Cache-Control: no-store`; a file's address
 * names its bytes, so it is kept for a year. The open answers are `noindex`.
 */
export function createPageRoutes(deps: {
  pages: PageStore;
  media: MediaStore;
}) {
  /**
   * Whether the person may read both files and the store has them readable:
   * holders first, `checkAccess` decides, and only then the files are asked.
   */
  async function holdsAll(
    person: Person,
    hashes: readonly string[]
  ): Promise<boolean> {
    const holders = await deps.media.holders(hashes);
    const mayRead = hashes.every((hash) =>
      checkAccess(person, {
        kind: "media",
        action: "read",
        holderIds: holders.get(hash) ?? [],
      })
    );
    if (!mayRead) {
      return false;
    }
    const readable = await deps.media.readable(hashes);
    return hashes.every((hash) => readable.has(hash));
  }

  /**
   * Whether each file is a picture, by the type the store read from its
   * bytes, as the open media route reads it. Asked only once the person may
   * read both, so it tells nothing of a file they do not hold.
   */
  async function allPictures(hashes: readonly string[]): Promise<boolean> {
    const files = await Promise.all(
      hashes.map((hash) => deps.media.open(hash))
    );
    return files.every(
      (file) =>
        file !== undefined &&
        PAGE_FILE_TYPES.some((type) => type === file.mediaType)
    );
  }

  return (
    new Elysia({ name: "muse-pages" })
      // A thrown error's 500 is never cached, whichever route threw.
      .onError(({ set }) => {
        set.headers["cache-control"] = "no-store";
      })
      .put(
        ROUTES.MUSE.PAGE,
        async ({ params, request, set }) => {
          const person = requirePerson(request);
          set.headers["cache-control"] = "no-store";
          const page = isPageId(params.id)
            ? readPublishPageRequest(await readJson(request))
            : undefined;
          if (page === undefined) {
            return refuse(set, "invalid_request");
          }
          const hashes = [page.pictureHash, page.depthHash];
          if (!(await holdsAll(person, hashes))) {
            return refuse(set, "media_missing");
          }
          if (!(await allPictures(hashes))) {
            return refuse(set, "invalid_request");
          }
          const put = deps.pages.put(person.id, params.id, page);
          if (put.outcome === "taken") {
            return refuse(set, "taken");
          }
          const reply: PublishPageResponse = {
            publishedAt: new Date(put.updatedAt).toISOString(),
          };
          return reply;
        },
        {
          // Read by hand above, so a body that is not JSON is the 400.
          parse: "none",
          detail: { operationId: "musePublishPage" },
        }
      )
      .delete(
        ROUTES.MUSE.PAGE,
        ({ params, request, set }) => {
          const person = requirePerson(request);
          set.headers["cache-control"] = "no-store";
          if (!isPageId(params.id)) {
            return refuse(set, "invalid_request");
          }
          // Another person's id, or one already gone, answers the same.
          deps.pages.remove(person.id, params.id);
          return new Response(null, {
            status: HTTP_STATUS.NO_CONTENT,
            headers: { "cache-control": "no-store" },
          });
        },
        { detail: { operationId: "museUnpublishPage" } }
      )
      .get(
        ROUTES.PAGES.PAGE,
        ({ params, set }) => {
          set.headers["cache-control"] = "no-store";
          set.headers["x-robots-tag"] = PAGE_ROBOTS;
          const page = isPageId(params.id)
            ? deps.pages.read(params.id)
            : undefined;
          if (page === undefined) {
            return refuse(set, "not_found");
          }
          const reply: PageResponse = {
            name: page.name,
            convention: page.convention,
            picture: mediaPath(page.id, page.pictureHash),
            depth: mediaPath(page.id, page.depthHash),
          };
          return reply;
        },
        { detail: { operationId: "openPage" } }
      )
      .get(
        ROUTES.PAGES.PAGE_MEDIA,
        async ({ params, set }) => {
          set.headers["x-robots-tag"] = PAGE_ROBOTS;
          const page = isPageId(params.id)
            ? deps.pages.read(params.id)
            : undefined;
          const ownFile =
            page !== undefined &&
            isMediaHash(params.hash) &&
            (params.hash === page.pictureHash ||
              params.hash === page.depthHash);
          const file = ownFile ? await deps.media.open(params.hash) : undefined;
          if (file === undefined) {
            // The same answer for an unknown page, another file, and a file
            // the store no longer has readable.
            set.headers["cache-control"] = "no-store";
            return refuse(set, "not_found");
          }
          set.headers["content-type"] = file.mediaType;
          set.headers["content-length"] = String(file.byteLength);
          set.headers["x-content-type-options"] = "nosniff";
          set.headers["content-security-policy"] = "sandbox";
          set.headers["cache-control"] = PAGE_MEDIA_CACHE_CONTROL;
          return Bun.file(file.path).stream();
        },
        { detail: { operationId: "openPageMedia" } }
      )
  );
}
