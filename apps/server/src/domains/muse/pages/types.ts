import type { PageConvention, PublishPageRequest } from "@splayflo/wire";

/** One `published_pages` row. */
export type PublishedPage = {
  id: string;
  personId: string;
  canvasId: string;
  pictureHash: string;
  depthHash: string;
  convention: PageConvention;
  name: string;
  /** Milliseconds, as is `updatedAt`. */
  createdAt: number;
  updatedAt: number;
};

/** What a publish did: a new page, the owner's page replaced, or an id another person owns. */
export type PutPageOutcome =
  | { outcome: "created" | "replaced"; updatedAt: number }
  | { outcome: "taken" };

/** Every query of the published pages. */
export type PageStore = {
  /** Creates the page, or replaces the person's own; leaves another person's as it is. */
  put: (
    personId: string,
    id: string,
    page: PublishPageRequest
  ) => PutPageOutcome;
  /** Deletes the person's page of that id; any other id is left as it is. */
  remove: (personId: string, id: string) => void;
  /** The page of that id, whoever owns it, or undefined. */
  read: (id: string) => PublishedPage | undefined;
};
