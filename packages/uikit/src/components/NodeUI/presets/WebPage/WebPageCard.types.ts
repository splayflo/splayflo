import type { ReactNode } from "react";
import type { NodeNamingProps } from "@/components/NodeUI/Node";
import type {
  DepthImageSize,
  DepthPreviewInput,
  DepthStatusTone,
} from "@/components/NodeUI/presets/DepthPreviewNode/DepthPreviewNode.types";
import type { DepthConvention } from "@/components/NodeUI/presets/depthMap/types";

/** Where the node's page stands, as the host reads it from its data. */
export type WebPageStatus =
  | { kind: "unpublished" }
  | { kind: "publishing" }
  /** The page is being taken down; it stays behind the link until that ends. */
  | { kind: "unpublishing" }
  | {
      kind: "published";
      /** ISO time the server confirmed the page. */
      publishedAt: string;
      /** The picture, depth map or encoding differ from what is live. */
      changed: boolean;
    }
  | {
      kind: "failed";
      reason: string;
      /** A page from an earlier publish is still live behind the link. */
      published: boolean;
    }
  /** The stored record has a shape the host cannot read; it is never overwritten. */
  | { kind: "unreadable" };

export type WebPageCardProps = {
  /** The host's handle ids for the two input sockets. */
  handleIds: { picture: string; depth: string };
  picture?: DepthPreviewInput;
  depth?: DepthPreviewInput;
  convention: DepthConvention;
  onConventionChange?: (convention: DepthConvention) => void;
  pictureConnected?: boolean;
  depthConnected?: boolean;
  /** Each image's pixel size from its metadata, known before it loads. */
  pictureSize?: DepthImageSize;
  depthSize?: DepthImageSize;
  /** Headline for the stage while it cannot draw: a few words. */
  inputMessage?: string;
  inputTone?: DepthStatusTone;
  status: WebPageStatus;
  /** The page's address once it has one; null before the first publish. */
  link: string | null;
  onPublish?: () => void;
  onUnpublish?: () => void;
  /** A reader tab: everything shows, but there is no Publish or Unpublish. */
  readOnly?: boolean;
  title?: string;
  naming?: NodeNamingProps;
  headerActions?: ReactNode;
  /** Trades the two wires: what feeds Picture feeds Depth map, and back. */
  onSwapInputs?: () => void;
  /** Mount React Flow's resize controls while the pointer is on the node. */
  resizable?: boolean;
  /** The card holds a size the user dragged; the stage grows with it. */
  sized?: boolean;
  onSizeChange?: (size: DepthImageSize) => void;
  className?: string;
};

/** The stage's own progress drawing the pair. */
export type WebPageStageStatus =
  | { phase: "loading" }
  | { phase: "ready" }
  | { phase: "error"; message: string };
