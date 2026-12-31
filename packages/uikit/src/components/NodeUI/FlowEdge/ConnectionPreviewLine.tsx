import { useStore as useNanoStore } from "@nanostores/react";
import type { ReactNode } from "react";
import {
  type NodeSocketModality,
  wireColorClass,
} from "@/components/NodeUI/NodeSocket/NodeSocket.tokens";
import { $edgeRoutes } from "@/stores/edgeRoutes";
import { cn } from "@/utils/cn";
import { RADIUS, roundedPath } from "@/utils/routing";
import { CONNECTION_PREVIEW_ID } from "./connectionPreview.constants";
import { WIRE_HALO_CLASS, WIRE_STROKE_CLASS } from "./wire.constants";

export type ConnectionPreviewLineProps = {
  /** The socket the drag started from; its hue tints the wire, unset is neutral. */
  socket?: NodeSocketModality;
};

/**
 * The routed orthogonal preview uses the same paint as the committed wire.
 * Gravity can seat it on a caught socket during the drag. Socket zones keep
 * its tip under the cursor until release.
 */
export function ConnectionPreviewLine({
  socket,
}: ConnectionPreviewLineProps): ReactNode {
  const preview = useNanoStore($edgeRoutes, {
    keys: [CONNECTION_PREVIEW_ID],
  })[CONNECTION_PREVIEW_ID];

  if (!preview) {
    return null;
  }

  const d = roundedPath(preview.points, RADIUS);

  // Same paint as a settled wire, down to the opacity: the preview used to be
  // drawn heavier than the edge it becomes, so releasing a connection visibly
  // thinned the wire under the cursor.
  return (
    <g
      className={cn(
        "opacity-[var(--wire-opacity,0.6)]",
        socket && wireColorClass(socket)
      )}
    >
      <path className={WIRE_HALO_CLASS} d={d} data-slot="connection-halo" />
      <path
        className={WIRE_STROKE_CLASS}
        d={d}
        data-slot="connection-preview"
      />
    </g>
  );
}
