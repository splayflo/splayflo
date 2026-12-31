import type { DepthConvention, WebPageStatus } from "@splayflo/uikit";
import type { WebPageRead } from "@/components/Flow/webPage/types";

/**
 * Where the node's page stands for the card. An unreadable record wins;
 * then a publish under way, then the last failure's words; otherwise the
 * stored record (an unpublish under way before the failure line), changed when the wired picture, depth map or encoding
 * differs from what is live.
 */
export function webPageStatus(input: {
  read: WebPageRead;
  publishing: boolean;
  unpublishing: boolean;
  failure: string | null;
  current: {
    pictureHash?: string;
    depthHash?: string;
    convention: DepthConvention;
  };
}): WebPageStatus {
  const { read, publishing, unpublishing, failure, current } = input;
  if (read.kind === "unreadable") {
    return { kind: "unreadable" };
  }
  if (publishing) {
    return { kind: "publishing" };
  }
  if (unpublishing) {
    return { kind: "unpublishing" };
  }
  const live = read.kind === "page" ? read.page.live : null;
  if (failure !== null) {
    return { kind: "failed", reason: failure, published: live !== null };
  }
  if (live === null) {
    return { kind: "unpublished" };
  }
  return {
    kind: "published",
    publishedAt: live.publishedAt,
    changed:
      current.pictureHash !== live.pictureHash ||
      current.depthHash !== live.depthHash ||
      current.convention !== live.convention,
  };
}
