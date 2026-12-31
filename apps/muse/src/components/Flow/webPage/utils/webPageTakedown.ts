import type { NodeTakedown } from "@splayflo/flow";
import {
  WEB_PAGE_DATA_KEY,
  WEB_PAGE_TAKEDOWN_PROGRESS,
  WEB_PAGE_TAKEDOWN_QUESTION,
} from "@/components/Flow/webPage/constants";
import { readWebPageData } from "./readWebPageData";
import { unpublishPage } from "./unpublishPage";

/**
 * A delete of a Web Page whose page is live asks first, sends the `DELETE`,
 * and (when that worked) writes `live: null`, keeping the id, before the
 * node goes. A page that cannot be read is never taken down here; the
 * server's cleanup takes it down once no canvas holds its id.
 */
export const WEB_PAGE_TAKEDOWN: NodeTakedown = {
  isUp: (data) => {
    const read = readWebPageData(data);
    return read.kind === "page" && read.page.live !== null;
  },
  question: WEB_PAGE_TAKEDOWN_QUESTION,
  progress: WEB_PAGE_TAKEDOWN_PROGRESS,
  takeDown: (data) => {
    const read = readWebPageData(data);
    return read.kind === "page"
      ? unpublishPage(read.page.pageId)
      : Promise.resolve(false);
  },
  downData: (data) => {
    const read = readWebPageData(data);
    return read.kind === "page"
      ? { ...data, [WEB_PAGE_DATA_KEY]: { ...read.page, live: null } }
      : data;
  },
  documentKeys: [WEB_PAGE_DATA_KEY],
};
