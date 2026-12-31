import { atom } from "nanostores";
import type { SnapCandidate } from "@/components/NodeUI/SocketGravity/SocketGravity.types";

/**
 * The socket gravity has caught during a single-wire drag, or `null`. Written
 * only by gravity, and only when it changes; the drag previews subscribe so
 * they settle on the socket the release will join. A group drag reports its
 * catch through `$groupWireProximity` instead.
 */
export const $gravitySnap = atom<SnapCandidate>(null);
