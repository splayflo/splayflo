import {
  ExpandBlock,
  MOTION_SPRING,
  Node,
  useMotionReduced,
} from "@splayflo/uikit";
import { ChevronDown, ChevronUp, X } from "@splayflo/uikit/icons";
import { AnimatePresence, motion } from "motion/react";
import { SELECT_OUT } from "@/nodes/sequences/constants";
import { DATATYPE_SOCKETS } from "@/registry/datatypeSockets.constants";
import { socketStateForRow } from "@/utils/socketStateForRow";
import { sameSelectSource } from "./selectedOutput";
import { selectItemHandle } from "./selectItemHandle";
import { selectItemLabel } from "./selectItemLabel";
import type { SelectPick, SelectSource } from "./types";

export function SelectOutputs({
  onSettled,
  unavailable,
  picks,
  source,
  urls,
  locked,
  wired,
  detached,
  move,
  toggle,
}: {
  onSettled: () => void;
  unavailable: boolean;
  picks: readonly SelectPick[];
  source: SelectSource | undefined;
  urls: ReadonlyMap<string, string>;
  locked: boolean;
  wired: ReadonlySet<string | null | undefined>;
  detached: readonly string[];
  move: (key: string, delta: number) => void;
  toggle: (pick: SelectPick) => void;
}) {
  const reduced = useMotionReduced();
  const rows: { handle: string; pick?: SelectPick }[] = [
    ...picks.map((pick) => ({
      handle: selectItemHandle(pick.socketKey),
      pick,
    })),
    ...detached.map((handle) => ({ handle })),
  ];
  return (
    <Node.Section>
      <AnimatePresence initial={false}>
        {unavailable && (
          <ExpandBlock key="warning">
            <p className="text-destructive text-meta">
              Reconnect the original source or remove its picks to use the
              ordered collection.
            </p>
          </ExpandBlock>
        )}
      </AnimatePresence>
      <AnimatePresence initial={false} onExitComplete={onSettled}>
        {rows.map(({ handle, pick }, i) => {
          if (!pick) {
            return (
              <ExpandBlock key={handle}>
                <Node.OutputRow
                  {...DATATYPE_SOCKETS.image}
                  handleId={handle}
                  isConnectable={false}
                  label="Unselected image"
                  socketState="wired"
                />
              </ExpandBlock>
            );
          }
          const label = selectItemLabel(pick.item);
          const present = sameSelectSource(pick, source);
          const thumb = urls.get(pick.item.payload.assetId);
          return (
            <ExpandBlock key={handle}>
              <motion.div
                className="flex items-center gap-1"
                layout={reduced ? false : "position"}
                onLayoutAnimationComplete={onSettled}
                transition={MOTION_SPRING.settle}
              >
                <span className="min-w-4 text-center font-mono text-meta text-muted-foreground">
                  {i + 1}
                </span>
                <span className="size-6 shrink-0">
                  {thumb && (
                    <img
                      alt=""
                      className="size-6 shrink-0 rounded-sm object-contain"
                      draggable={false}
                      height={24}
                      src={thumb}
                      width={24}
                    />
                  )}
                </span>
                <Node.Action
                  aria-label={`Move ${label} earlier`}
                  disabled={locked || i === 0}
                  onClick={() => move(pick.socketKey, -1)}
                  shape="inline"
                >
                  <ChevronUp aria-hidden />
                </Node.Action>
                <Node.Action
                  aria-label={`Move ${label} later`}
                  disabled={locked || i === picks.length - 1}
                  onClick={() => move(pick.socketKey, 1)}
                  shape="inline"
                >
                  <ChevronDown aria-hidden />
                </Node.Action>
                <Node.Action
                  aria-label={`Remove ${label} from selection`}
                  disabled={locked}
                  onClick={() => toggle(pick)}
                  shape="inline"
                >
                  <X aria-hidden />
                </Node.Action>
                <Node.OutputRow
                  {...DATATYPE_SOCKETS.image}
                  className="min-w-0 flex-1"
                  handleId={handle}
                  isConnectable={present && !locked}
                  label={label}
                  socketState={socketStateForRow({
                    isRunning: false,
                    isWired: wired.has(handle),
                  })}
                  typeHint={present ? undefined : "Disconnected"}
                />
              </motion.div>
            </ExpandBlock>
          );
        })}
      </AnimatePresence>

      <Node.OutputRow
        {...DATATYPE_SOCKETS.image}
        handleId={SELECT_OUT}
        isConnectable={!locked}
        label="Ordered images"
        socketState={socketStateForRow({
          isRunning: false,
          isWired: wired.has(SELECT_OUT),
        })}
        typeHint={String(picks.length)}
      />
    </Node.Section>
  );
}
