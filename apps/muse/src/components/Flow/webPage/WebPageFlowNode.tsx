import { useStore } from "@nanostores/react";
import {
  $flowLlmCompletions,
  $flowRuns,
  fieldScope,
  getSourceLabel,
  mergeNodeDataPatch,
  NodeCloseButton,
  STRUCTURE_SCOPE,
  swapDepthLightEdges,
  useAssetUrl,
  useCanvasHistory,
  useCanvasWriterStatus,
  useFlowCanvasId,
  useFlowStorage,
  useNodeName,
  useStrictNodeDataWrite,
  useUpdateNodeData,
} from "@splayflo/flow";
import { type DepthStatusTone, WebPageCard } from "@splayflo/uikit";
import {
  type NodeProps,
  useNodeConnections,
  useNodesData,
  useReactFlow,
} from "@xyflow/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { PAGE_ORIGIN } from "@/components/Flow/apiBase";
import {
  WEB_PAGE_DEPTH_HANDLE,
  WEB_PAGE_PICTURE_HANDLE,
} from "@/components/Flow/constants";
import { readDepthPreviewSettings } from "@/components/Flow/depthPreview/utils/readDepthPreviewSettings";
import { resolveDepthPreviewImage } from "@/components/Flow/depthPreview/utils/resolveDepthPreviewImage";
import { createMuseMediaRemote } from "@/flowStorage/createMuseMediaRemote";
import { museSession } from "@/session/museSession";
import { WEB_PAGE_DATA_KEY, WEB_PAGE_FAILURE_WORDS } from "./constants";
import type { WebPageLive } from "./types";
import { ensurePageMedia } from "./utils/ensurePageMedia";
import { mintPageId } from "./utils/mintPageId";
import { pageUrl } from "./utils/pageUrl";
import { publishPage } from "./utils/publishPage";
import { readWebPageData } from "./utils/readWebPageData";
import { unpublishPage } from "./utils/unpublishPage";
import { webPageStatus } from "./utils/webPageStatus";

const SWAP_HANDLES = {
  pictureHandle: WEB_PAGE_PICTURE_HANDLE,
  depthHandle: WEB_PAGE_DEPTH_HANDLE,
};
const PAGE_KEYS = [WEB_PAGE_DATA_KEY];

export function WebPageFlowNode({ id, data }: NodeProps) {
  const history = useCanvasHistory();
  const reactFlow = useReactFlow();
  const updateData = useUpdateNodeData(id, mergeNodeDataPatch);
  const naming = useNodeName(id, "webPage", data).titleProps;
  const owner = useCanvasWriterStatus() === "owner";
  const strictWrite = useStrictNodeDataWrite();
  const canvasId = useFlowCanvasId();
  const media = useFlowStorage().media;
  const { convention } = readDepthPreviewSettings(data);
  const read = readWebPageData(data);
  const [publishing, setPublishing] = useState(false);
  const [unpublishing, setUnpublishing] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  // A press while a publish or an unpublish runs is ignored.
  const busyRef = useRef(false);
  // Aborted when the card goes: a publish then sends no request that has
  // not left yet, and waits for no sign-in.
  const unmountRef = useRef(new AbortController());
  useEffect(() => {
    const controller = new AbortController();
    unmountRef.current = controller;
    return () => controller.abort();
  }, []);

  const pictureEdge = useNodeConnections({
    handleType: "target",
    handleId: WEB_PAGE_PICTURE_HANDLE,
  })[0];
  const depthEdge = useNodeConnections({
    handleType: "target",
    handleId: WEB_PAGE_DEPTH_HANDLE,
  })[0];
  const sourceIds = useMemo(
    () =>
      [...new Set([pictureEdge?.source, depthEdge?.source])].filter(
        (sourceId): sourceId is string => sourceId !== undefined
      ),
    [pictureEdge?.source, depthEdge?.source]
  );
  const sources = useNodesData(sourceIds);
  const runs = useStore($flowRuns);
  const completions = useStore($flowLlmCompletions);
  const pictureSource = sources.find(
    (source) => source.id === pictureEdge?.source
  );
  const picture = resolveDepthPreviewImage(
    pictureSource,
    pictureEdge?.sourceHandle,
    runs,
    completions
  );
  const depth = resolveDepthPreviewImage(
    sources.find((source) => source.id === depthEdge?.source),
    depthEdge?.sourceHandle,
    runs,
    completions
  );
  const pictureUrl = useAssetUrl(picture?.assetId);
  const depthUrl = useAssetUrl(depth?.assetId);
  const pairId =
    picture && depth ? JSON.stringify([picture.assetId, depth.assetId]) : "";
  let inputMessage: string | undefined;
  let inputTone: DepthStatusTone = "idle";
  // With a wire missing, the card says what to connect.
  if (!(pictureEdge && depthEdge)) {
    // Nothing to add.
  } else if (!(picture && depth)) {
    inputMessage = "One image per wire";
    inputTone = "warning";
  } else if (pictureUrl.blobPending || depthUrl.blobPending) {
    inputMessage = "Loading images…";
    inputTone = "busy";
  } else if (!(pictureUrl.hasBlob && depthUrl.hasBlob)) {
    inputMessage = "Image missing from this browser";
    inputTone = "danger";
  }

  const live = read.kind === "page" ? read.page.live : null;
  const status = webPageStatus({
    read,
    publishing,
    unpublishing,
    failure,
    current: {
      pictureHash: picture?.assetId,
      depthHash: depth?.assetId,
      convention,
    },
  });
  const link =
    read.kind === "page" && live !== null
      ? pageUrl(read.page.pageId, PAGE_ORIGIN)
      : null;

  const publish = async () => {
    if (!owner || busyRef.current || !(picture && depth && pictureSource)) {
      return;
    }
    busyRef.current = true;
    setPublishing(true);
    setFailure(null);
    const { signal } = unmountRef.current;
    try {
      // (1) The id is on the node before anything leaves, so a retry after
      // a lost answer reuses it and never makes a second page.
      const chosen: { pageId: string | null; hadLive: boolean } = {
        pageId: null,
        hadLive: false,
      };
      await strictWrite(
        id,
        (nodeData) => {
          const stored = readWebPageData(nodeData);
          if (stored.kind === "page") {
            chosen.pageId = stored.page.pageId;
            chosen.hadLive = stored.page.live !== null;
            return null;
          }
          if (stored.kind === "unreadable") {
            return null;
          }
          const pageId = mintPageId();
          chosen.pageId = pageId;
          return {
            ...nodeData,
            [WEB_PAGE_DATA_KEY]: { version: 1, pageId, live: null },
          };
        },
        { documentKeys: PAGE_KEYS }
      );
      const { pageId, hadLive } = chosen;
      if (pageId === null) {
        setFailure(WEB_PAGE_FAILURE_WORDS.failed);
        return;
      }
      // (2) The server holds both files.
      const ensured = await ensurePageMedia(
        [picture.assetId, depth.assetId],
        {
          get: media.get,
          put: (blob) => media.put(blob),
          remote: createMuseMediaRemote({
            personId: () => museSession.tabPersonId(),
          }),
        },
        signal
      );
      if (ensured !== "ok") {
        setFailure(WEB_PAGE_FAILURE_WORDS[ensured]);
        return;
      }
      // (3) The page. A card gone by now sends nothing; one gone while the
      // PUT is out learns below whether it landed.
      const result = await publishPage(
        pageId,
        {
          pictureHash: picture.assetId,
          depthHash: depth.assetId,
          convention,
          name: getSourceLabel(pictureSource, pictureEdge?.sourceHandle),
          canvasId,
        },
        { signal }
      );
      if (!result.ok) {
        setFailure(WEB_PAGE_FAILURE_WORDS[result.reason]);
        return;
      }
      // (4) What is live now.
      const recorded = await recordLive(pageId, {
        pictureHash: picture.assetId,
        depthHash: depth.assetId,
        convention,
        publishedAt: result.publishedAt,
      });
      // A page the node does not hold is a page nobody can take down: the
      // node was deleted, or holds another id, while the PUT was out. A
      // write that failed leaves an earlier live page as it was, and takes
      // down one only this publish put up.
      if (recorded === "skipped" || (recorded === "failed" && !hadLive)) {
        await unpublishPage(pageId);
      }
      if (recorded === "failed") {
        setFailure(WEB_PAGE_FAILURE_WORDS.failed);
      }
    } catch (error) {
      console.error("muse: publishing the page failed:", error);
      setFailure(WEB_PAGE_FAILURE_WORDS.failed);
    } finally {
      busyRef.current = false;
      setPublishing(false);
    }
  };

  /** Step 4's write: `written`, `skipped` (node gone or another id), or `failed`. */
  const recordLive = async (
    pageId: string,
    next: WebPageLive
  ): Promise<"written" | "skipped" | "failed"> => {
    const outcome = { written: false };
    try {
      await strictWrite(
        id,
        (nodeData) => {
          const stored = readWebPageData(nodeData);
          if (!(stored.kind === "page" && stored.page.pageId === pageId)) {
            return null;
          }
          outcome.written = true;
          return {
            ...nodeData,
            [WEB_PAGE_DATA_KEY]: { ...stored.page, live: next },
          };
        },
        { documentKeys: PAGE_KEYS }
      );
    } catch (error) {
      console.error("muse: recording the published page failed:", error);
      return "failed";
    }
    return outcome.written ? "written" : "skipped";
  };

  const unpublish = async () => {
    if (!owner || busyRef.current || read.kind !== "page") {
      return;
    }
    const { pageId } = read.page;
    busyRef.current = true;
    setUnpublishing(true);
    setFailure(null);
    try {
      if (!(await unpublishPage(pageId))) {
        setFailure(WEB_PAGE_FAILURE_WORDS.unpublish);
        return;
      }
      // The id stays, so a later Publish brings the same link back.
      try {
        await strictWrite(
          id,
          (nodeData) => {
            const stored = readWebPageData(nodeData);
            if (!(stored.kind === "page" && stored.page.pageId === pageId)) {
              return null;
            }
            return {
              ...nodeData,
              [WEB_PAGE_DATA_KEY]: { ...stored.page, live: null },
            };
          },
          { documentKeys: PAGE_KEYS }
        );
      } catch (error) {
        // The page is down; only the card's record of it is not.
        console.error("muse: recording the unpublished page failed:", error);
        setFailure(WEB_PAGE_FAILURE_WORDS.unpublishNotRecorded);
      }
    } finally {
      busyRef.current = false;
      setUnpublishing(false);
    }
  };

  return (
    <WebPageCard
      convention={convention}
      depth={
        depth && depthUrl.src
          ? {
              src: depthUrl.src,
              name: depth.name,
              width: depth.width,
              height: depth.height,
              pairId,
            }
          : undefined
      }
      depthConnected={depthEdge !== undefined}
      depthSize={
        depth ? { width: depth.width, height: depth.height } : undefined
      }
      handleIds={{
        picture: WEB_PAGE_PICTURE_HANDLE,
        depth: WEB_PAGE_DEPTH_HANDLE,
      }}
      headerActions={<NodeCloseButton />}
      inputMessage={inputMessage}
      inputTone={inputTone}
      link={link}
      naming={naming}
      onConventionChange={(next) =>
        history.record(
          "Depth encoding",
          () => updateData({ convention: next }),
          { scope: fieldScope(id, ["convention"]) }
        )
      }
      onPublish={() => {
        publish();
      }}
      // React Flow's resizer writes the size onto the node. This records only
      // that the size came from the user, so `reconcileNodeSizes` keeps it.
      onSizeChange={() => updateData({ cardFit: "manual" })}
      onSwapInputs={() =>
        history.record(
          "Swap inputs",
          () =>
            reactFlow.setEdges((edges) =>
              swapDepthLightEdges(edges, id, SWAP_HANDLES)
            ),
          { scope: STRUCTURE_SCOPE }
        )
      }
      onUnpublish={() => {
        unpublish();
      }}
      picture={
        picture && pictureUrl.src
          ? {
              src: pictureUrl.src,
              name: picture.name,
              width: picture.width,
              height: picture.height,
              pairId,
            }
          : undefined
      }
      pictureConnected={pictureEdge !== undefined}
      pictureSize={
        picture ? { width: picture.width, height: picture.height } : undefined
      }
      readOnly={!owner}
      resizable
      sized={data.cardFit === "manual"}
      status={status}
    />
  );
}
