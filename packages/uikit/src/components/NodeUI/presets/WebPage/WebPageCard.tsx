import { AnimatePresence, motion } from "motion/react";
import { useCallback, useRef, useState } from "react";
import { ExpandBlock } from "@/components/ExpandBlock";
import { Node } from "@/components/NodeUI/Node";
import { nodeActionVariants } from "@/components/NodeUI/Node/NodeAction";
import {
  DEPTH_PREVIEW_RESIZE_MAX_HEIGHT_CLASS,
  DEPTH_PREVIEW_RESIZE_MAX_HEIGHT_PX,
  DEPTH_PREVIEW_RESIZE_MAX_WIDTH_CLASS,
  DEPTH_PREVIEW_RESIZE_MAX_WIDTH_PX,
  DEPTH_PREVIEW_RESIZE_MIN_HEIGHT_CLASS,
  DEPTH_PREVIEW_RESIZE_MIN_HEIGHT_PX,
  DEPTH_PREVIEW_RESIZE_MIN_WIDTH_CLASS,
  DEPTH_PREVIEW_RESIZE_MIN_WIDTH_PX,
  DEPTH_STAGE_MAX_PX,
  DEPTH_STATUS_DEFAULT_SIZE,
} from "@/components/NodeUI/presets/DepthPreviewNode/constants";
import { depthImageSize } from "@/components/NodeUI/presets/DepthPreviewNode/utils/depthImageSize";
import { DepthEncoding } from "@/components/NodeUI/presets/depthMap/DepthEncoding";
import { depthAspectsMatch } from "@/components/NodeUI/presets/depthMap/depthAspectsMatch";
import { StageFrame } from "@/components/NodeUI/presets/StageFrame";
import { StageStatus } from "@/components/NodeUI/presets/StageStatus";
import { useHoverResizer } from "@/components/NodeUI/presets/useHoverResizer/useHoverResizer";
import { useCopiedFeedback } from "@/components/NodeUI/presets/ViewerNode/ViewerActions/useCopiedFeedback";
import {
  ArrowDownUp,
  Check,
  Copy,
  ExternalLink,
  LoaderCircle,
  Upload,
} from "@/icons";
import { MOTION_SPRING } from "@/motion";
import { cn } from "@/utils/cn";
import { WEB_PAGE_WORDS } from "./constants";
import { SettleBox } from "./SettleBox";
import { UnpublishControl } from "./UnpublishControl";
import { useContentWidth } from "./useContentWidth/useContentWidth";
import {
  currentStageStatus,
  type StoredStageStatus,
} from "./utils/currentStageStatus";
import { webPageStatusWords } from "./utils/webPageStatusWords";
import type { WebPageCardProps, WebPageStageStatus } from "./WebPageCard.types";
import { WebPageStage } from "./WebPageStage";

/**
 * Presentational node: the host owns the inputs, the page's record, Publish
 * and Unpublish. The card draws the room itself, as the page does on a
 * computer, and says where the page stands.
 */
export function WebPageCard({
  handleIds,
  picture,
  depth,
  convention,
  onConventionChange,
  pictureConnected = Boolean(picture),
  depthConnected = Boolean(depth),
  pictureSize,
  depthSize,
  inputMessage,
  inputTone = "idle",
  status,
  link,
  onPublish,
  onUnpublish,
  readOnly = false,
  title = WEB_PAGE_WORDS.title,
  naming,
  headerActions,
  onSwapInputs,
  resizable = false,
  sized = false,
  onSizeChange,
  className,
}: WebPageCardProps) {
  const [storedStage, setStoredStage] = useState<StoredStageStatus | null>(
    null
  );
  const { copied, flagCopied } = useCopiedFeedback();
  const { resizer, cardRef } = useHoverResizer({
    maxHeight: DEPTH_PREVIEW_RESIZE_MAX_HEIGHT_PX,
    maxWidth: DEPTH_PREVIEW_RESIZE_MAX_WIDTH_PX,
    minHeight: DEPTH_PREVIEW_RESIZE_MIN_HEIGHT_PX,
    minWidth: DEPTH_PREVIEW_RESIZE_MIN_WIDTH_PX,
    onSizeChange,
    resizable,
  });
  const pictureShape = depthImageSize(pictureSize, picture);
  const depthShape = depthImageSize(depthSize, depth);
  const shapeMismatch =
    pictureShape !== undefined &&
    depthShape !== undefined &&
    !depthAspectsMatch(
      pictureShape.width,
      pictureShape.height,
      depthShape.width,
      depthShape.height
    );
  // A missing picture is the more urgent fix; the shape warning waits for it.
  const shapeWarning = shapeMismatch && inputTone !== "danger";
  const paired = Boolean(picture && depth) && !shapeMismatch;
  const stageKey =
    picture && depth
      ? `${picture.src}:${picture.pairId}:${depth.src}:${depth.pairId}:${convention}`
      : "";
  // A report about the previous pair never counts for a new one.
  const stage = currentStageStatus(storedStage, stageKey);
  const onStageStatus = useCallback(
    (status: WebPageStageStatus) => setStoredStage({ key: stageKey, status }),
    [stageKey]
  );
  const draws = paired && stage.phase === "ready";
  const stageFailed = paired && stage.phase === "error";
  const publishing = status.kind === "publishing";
  const unpublishing = status.kind === "unpublishing";
  // While either runs, neither Publish nor Unpublish takes a press.
  const busy = publishing || unpublishing;
  // A page is behind the link: published, kept by a failed republish, being
  // republished (a link while publishing means one is already live), or
  // still up while it is taken down.
  const live =
    status.kind === "published" ||
    (status.kind === "failed" && status.published) ||
    (publishing && link !== null) ||
    unpublishing;
  const failed = status.kind === "failed" || status.kind === "unreadable";
  const words = webPageStatusWords(status, new Date());
  const canUnpublish = live && onUnpublish !== undefined;
  const [askingState, setAskingState] = useState(false);
  // The confirm can only be up while there is an Unpublish to confirm.
  const asking = askingState && canUnpublish && !busy;
  const [publishMoving, setPublishMoving] = useState(false);
  const publishBoxRef = useRef<HTMLDivElement>(null);
  const publishWidth = useContentWidth(publishBoxRef);
  const publishBoxWidth = asking ? 0 : publishWidth;

  return (
    <Node
      className={cn(
        sized
          ? cn(
              "flex h-full w-full flex-col",
              DEPTH_PREVIEW_RESIZE_MIN_WIDTH_CLASS,
              DEPTH_PREVIEW_RESIZE_MIN_HEIGHT_CLASS,
              DEPTH_PREVIEW_RESIZE_MAX_WIDTH_CLASS,
              DEPTH_PREVIEW_RESIZE_MAX_HEIGHT_CLASS
            )
          : "w-[26rem] max-w-full",
        className
      )}
      ref={cardRef}
      state={
        failed || stageFailed
          ? "error"
          : busy
            ? "running"
            : status.kind === "published"
              ? status.changed
                ? "dirty"
                : "complete"
              : "idle"
      }
    >
      {resizer}
      <Node.Header>
        <Node.Status
          hint={WEB_PAGE_WORDS.statusHint}
          label={
            stageFailed
              ? WEB_PAGE_WORDS.stageFailed
              : status.kind === "unreadable"
                ? WEB_PAGE_WORDS.headerUnreadable
                : status.kind === "failed"
                  ? WEB_PAGE_WORDS.headerPublishFailed
                  : publishing
                    ? WEB_PAGE_WORDS.headerPublishing
                    : unpublishing
                      ? WEB_PAGE_WORDS.headerUnpublishing
                      : status.kind === "published"
                        ? status.changed
                          ? WEB_PAGE_WORDS.headerChanged
                          : WEB_PAGE_WORDS.headerPublished
                        : shapeMismatch
                          ? WEB_PAGE_WORDS.shapesDiffer
                          : paired
                            ? WEB_PAGE_WORDS.headerReady
                            : WEB_PAGE_WORDS.headerAwaiting
          }
        />
        {naming ? <Node.Title {...naming} /> : <Node.Title>{title}</Node.Title>}
        <Node.HeaderActions>
          {onSwapInputs ? (
            <Node.Action
              aria-label={WEB_PAGE_WORDS.swapInputs}
              disabled={readOnly || !(pictureConnected || depthConnected)}
              onClick={onSwapInputs}
              shape="icon"
              title={WEB_PAGE_WORDS.swapInputs}
            >
              <ArrowDownUp aria-hidden />
            </Node.Action>
          ) : null}
          {headerActions}
        </Node.HeaderActions>
      </Node.Header>
      <Node.Section className={cn("relative min-h-32 p-0", sized && "flex-1")}>
        {picture && depth && !shapeMismatch ? (
          <WebPageStage
            convention={convention}
            depth={depth}
            key={stageKey}
            onStatus={onStageStatus}
            picture={picture}
            size={pictureShape ?? depthShape ?? DEPTH_STATUS_DEFAULT_SIZE}
            sized={sized}
          />
        ) : (
          <StageFrame
            maxHeight={DEPTH_STAGE_MAX_PX}
            panel={
              shapeWarning && pictureShape && depthShape ? (
                <StageStatus
                  detail={`${WEB_PAGE_WORDS.pictureSize} ${pictureShape.width} × ${pictureShape.height} · ${WEB_PAGE_WORDS.depthSize} ${depthShape.width} × ${depthShape.height}`}
                  title={WEB_PAGE_WORDS.shapesDiffer}
                  tone="warning"
                  underConnections
                />
              ) : (
                <StageStatus
                  title={inputMessage ?? WEB_PAGE_WORDS.connect}
                  tone={inputTone}
                  underConnections
                />
              )
            }
            size={pictureShape ?? depthShape ?? DEPTH_STATUS_DEFAULT_SIZE}
            sized={sized}
          />
        )}
        <Node.ConnectionOverlay active edge="top" reveal="inputs">
          <div className="flex flex-col gap-3.5">
            <Node.Row
              binding="wired"
              handleId={handleIds.picture}
              label={WEB_PAGE_WORDS.pictureRow}
              required
              shape="diamond"
              socketState={pictureConnected ? "wired" : "idle"}
              subtype="raster"
              wiredValue={
                picture?.name ??
                (pictureConnected
                  ? WEB_PAGE_WORDS.waitingPicture
                  : WEB_PAGE_WORDS.connectPicture)
              }
            />
            <Node.Row
              binding="wired"
              handleId={handleIds.depth}
              label={WEB_PAGE_WORDS.depthRow}
              required
              shape="diamond"
              socketState={depthConnected ? "wired" : "idle"}
              subtype="raster"
              wiredValue={
                depth?.name ??
                (depthConnected
                  ? WEB_PAGE_WORDS.waitingDepth
                  : WEB_PAGE_WORDS.connectDepth)
              }
            />
          </div>
        </Node.ConnectionOverlay>
      </Node.Section>

      <AnimatePresence initial={false}>
        {stageFailed && stage.phase === "error" ? (
          <ExpandBlock key="stage-error">
            <Node.Section className="pb-0">
              <Node.StatusPanel role="status" tone="warning">
                {stage.message}
              </Node.StatusPanel>
            </Node.Section>
          </ExpandBlock>
        ) : null}
      </AnimatePresence>
      <Node.Section>
        <DepthEncoding
          convention={convention}
          label={WEB_PAGE_WORDS.encoding}
          onChange={readOnly ? undefined : onConventionChange}
        />
        <div className="flex flex-col">
          <AnimatePresence initial={false}>
            <ExpandBlock key="status">
              <p
                aria-live="polite"
                className={cn(
                  "text-meta",
                  failed
                    ? "text-badge-danger-text"
                    : status.kind === "published" && status.changed
                      ? "text-badge-warning-text"
                      : "text-muted-foreground"
                )}
                data-slot="web-page-status"
              >
                {words}
              </p>
            </ExpandBlock>
          </AnimatePresence>
          <AnimatePresence initial={false}>
            {link ? (
              <ExpandBlock className="pt-3" key="link">
                <div
                  className="flex items-center gap-1"
                  data-slot="web-page-link"
                >
                  <span className="nodrag nopan min-w-0 flex-1 cursor-text select-text truncate font-mono text-meta">
                    {link}
                  </span>
                  <Node.Action
                    aria-label={WEB_PAGE_WORDS.copyLink}
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(link);
                        flagCopied();
                      } catch {
                        // Clipboard access can be denied outside a user-granted browser context.
                      }
                    }}
                    shape="icon"
                    title={WEB_PAGE_WORDS.copyLink}
                  >
                    {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
                  </Node.Action>
                  <a
                    aria-label={WEB_PAGE_WORDS.openLink}
                    className={nodeActionVariants({ shape: "icon" })}
                    href={link}
                    rel="noreferrer"
                    target="_blank"
                    title={WEB_PAGE_WORDS.openLink}
                  >
                    <ExternalLink aria-hidden />
                  </a>
                </div>
              </ExpandBlock>
            ) : null}
          </AnimatePresence>
        </div>
      </Node.Section>
      {readOnly ? null : (
        // The gap lives inside Publish's box, so Cancel keeps the corner when Publish gives way.
        <Node.Footer className="gap-0">
          <AnimatePresence initial={false}>
            {canUnpublish ? (
              <SettleBox className="flex shrink-0 justify-end" key="unpublish">
                <UnpublishControl
                  busy={unpublishing}
                  disabled={busy}
                  onAskingChange={setAskingState}
                  onUnpublish={onUnpublish}
                />
              </SettleBox>
            ) : null}
          </AnimatePresence>
          {/* Publish gives way while the confirm is up: the confirm and
              Publish again are wider together than the footer. Its width is
              a layout width, so a zoomed canvas settles where it rests. */}
          <motion.div
            animate={{
              opacity: asking ? 0 : 1,
              ...(publishBoxWidth === null ? {} : { width: publishBoxWidth }),
            }}
            aria-hidden={asking ? true : undefined}
            className={cn(
              "flex shrink-0 justify-end",
              (asking || publishMoving) && "[clip-path:inset(0)]"
            )}
            data-slot="web-page-publish"
            inert={asking}
            initial={false}
            onAnimationComplete={() => setPublishMoving(false)}
            onAnimationStart={() => setPublishMoving(true)}
            ref={publishBoxRef}
            transition={MOTION_SPRING.settle}
          >
            <div className="flex shrink-0 pl-2">
              <Node.Action
                disabled={
                  !(onPublish && draws) || busy || status.kind === "unreadable"
                }
                onClick={onPublish}
                shape="text"
              >
                {publishing ? (
                  <LoaderCircle aria-hidden className="animate-spin" />
                ) : (
                  <Upload aria-hidden />
                )}
                {live ? WEB_PAGE_WORDS.publishAgain : WEB_PAGE_WORDS.publish}
              </Node.Action>
            </div>
          </motion.div>
        </Node.Footer>
      )}
    </Node>
  );
}
