import { useFlowStorage } from "@splayflo/flow";
import { Button } from "@splayflo/uikit";
import * as React from "react";
import { createMuseFlowRegistry } from "@/components/Flow/flowRegistry";
import { useLoadedCatalog } from "@/components/Flow/useLoadedCatalog";
import { SessionCard } from "@/components/Session/SessionCard";
import type { LegacyMoveProgress, MuseLegacy } from "@/legacy/types";
import { AccountRow } from "./AccountRow";
import {
  CONTINUE_LABEL,
  KEEP_IT_HERE_LABEL,
  LEGACY_QUESTION_TEXT,
  MOVE_FAILED_TEXT,
  MOVE_INTO_ACCOUNT_LABEL,
  MOVE_STOPPED_SIGNING_OUT_TEXT,
  MOVE_WITHOUT_THEM_LABEL,
  MOVE_WITHOUT_UNREADABLE_QUESTION,
  MOVING_TEXT,
  NOT_MINE_LABEL,
  NOT_NOW_LABEL,
} from "./constants";

type LegacyQuestionScreenProps = {
  /** The signed-in person's email, shown on the account row above the Move button. */
  email: string;
  legacy: Pick<MuseLegacy, "move" | "notNow" | "notMine">;
  /** `ask` shows the question; `move` starts the move at once (the orb's "Move this browser's canvases"). */
  start: "ask" | "move";
  /** The question's end: the route runs its loader again (`router.invalidate()`). */
  onDone: () => void;
};

type Step =
  | { kind: "asking" }
  | { kind: "answering" }
  | { kind: "moving"; progress: LegacyMoveProgress | null }
  | {
      kind: "confirming";
      name: string;
      unreadable: number;
      answer: (yes: boolean) => void;
    }
  | { kind: "left"; names: string[]; signingOut: boolean }
  | { kind: "failed" };

/** "<name>: N histories cannot be read." */
function unreadableLine(name: string, unreadable: number): string {
  return `${name}: ${unreadable} ${unreadable === 1 ? "history" : "histories"} cannot be read.`;
}

/**
 * The first sign-in question (sync spec §12, row 14), on the session
 * screens' card: the person's account on a row of its own, then "Move them
 * into this account", "Not now" or "Not mine". Move builds Muse's registry and loads the model catalog here, shows
 * each canvas as it moves, asks "Move it without them?" for a canvas with
 * histories that cannot be read, and at the end names every canvas it
 * skipped ("Not moved: <names>.") and says when a sign-out stopped it,
 * before Continue. Every answer ends with `onDone`, which runs the route's
 * loader again.
 */
export function LegacyQuestionScreen({
  email,
  legacy,
  start,
  onDone,
}: LegacyQuestionScreenProps) {
  const { media } = useFlowStorage();
  const registry = React.useMemo(
    () => createMuseFlowRegistry({ media }),
    [media]
  );
  const catalog = useLoadedCatalog();
  const [step, setStep] = React.useState<Step>(
    start === "move" ? { kind: "moving", progress: null } : { kind: "asking" }
  );
  // One move per screen: StrictMode runs the starting effect twice.
  const moving = React.useRef(false);
  const progress = React.useRef<LegacyMoveProgress | null>(null);

  const move = React.useCallback(() => {
    if (moving.current) {
      return;
    }
    moving.current = true;
    setStep({ kind: "moving", progress: null });
    legacy
      .move({
        registry,
        catalog,
        onProgress: (next) => {
          progress.current = next;
          setStep({ kind: "moving", progress: next });
        },
        confirmUnreadable: ({ name, unreadable }) =>
          new Promise((resolve) => {
            setStep({
              kind: "confirming",
              name,
              unreadable,
              answer: (yes) => {
                setStep({ kind: "moving", progress: progress.current });
                resolve(yes);
              },
            });
          }),
      })
      .then(
        ({ skipped, signingOut }) => {
          if (skipped.length === 0 && !signingOut) {
            onDone();
          } else {
            setStep({
              kind: "left",
              names: skipped.map(({ name }) => name),
              signingOut,
            });
          }
        },
        (error: unknown) => {
          console.warn("muse: moving this browser's canvases failed", error);
          setStep({ kind: "failed" });
        }
      );
  }, [legacy, registry, catalog, onDone]);

  React.useEffect(() => {
    if (start === "move") {
      move();
    }
  }, [start, move]);

  const notMine = () => {
    setStep({ kind: "answering" });
    legacy.notMine().then(onDone, (error: unknown) => {
      // The canvases open either way; unrecorded, the question comes back
      // at the next page load.
      console.warn("muse: Not mine could not be recorded", error);
      onDone();
    });
  };

  let lines: React.ReactNode;
  switch (step.kind) {
    case "asking":
    case "answering":
      lines = (
        <>
          <p className="text-foreground text-sm">{LEGACY_QUESTION_TEXT}</p>
          <AccountRow email={email} />
          <Button
            className="h-auto min-h-10 whitespace-normal py-2 leading-snug"
            disabled={step.kind === "answering"}
            onClick={move}
            type="button"
          >
            {MOVE_INTO_ACCOUNT_LABEL}
          </Button>
          <Button
            disabled={step.kind === "answering"}
            onClick={() => {
              legacy.notNow();
              onDone();
            }}
            type="button"
            variant="outline"
          >
            {NOT_NOW_LABEL}
          </Button>
          <Button
            disabled={step.kind === "answering"}
            onClick={notMine}
            type="button"
            variant="plain"
          >
            {NOT_MINE_LABEL}
          </Button>
        </>
      );
      break;
    case "moving":
      lines = (
        <output className="text-foreground text-sm">
          {step.progress === null
            ? MOVING_TEXT
            : `Moving ${step.progress.name} (${step.progress.index} of ${step.progress.total})…`}
        </output>
      );
      break;
    case "confirming":
      lines = (
        <>
          <p className="text-foreground text-sm">
            {unreadableLine(step.name, step.unreadable)}
          </p>
          <p className="text-foreground text-sm">
            {MOVE_WITHOUT_UNREADABLE_QUESTION}
          </p>
          <Button onClick={() => step.answer(true)} type="button">
            {MOVE_WITHOUT_THEM_LABEL}
          </Button>
          <Button
            onClick={() => step.answer(false)}
            type="button"
            variant="outline"
          >
            {KEEP_IT_HERE_LABEL}
          </Button>
        </>
      );
      break;
    case "left":
      lines = (
        <>
          {step.signingOut ? (
            <p className="text-foreground text-sm">
              {MOVE_STOPPED_SIGNING_OUT_TEXT}
            </p>
          ) : null}
          {step.names.length > 0 ? (
            <output className="text-foreground text-sm">
              {`Not moved: ${step.names.join(", ")}.`}
            </output>
          ) : null}
          <Button onClick={onDone} type="button">
            {CONTINUE_LABEL}
          </Button>
        </>
      );
      break;
    case "failed":
      lines = (
        <>
          <p className="text-destructive text-sm" role="alert">
            {MOVE_FAILED_TEXT}
          </p>
          <Button onClick={onDone} type="button">
            {CONTINUE_LABEL}
          </Button>
        </>
      );
      break;
    default: {
      const _exhaustive: never = step;
      throw new Error(`Unhandled step: ${JSON.stringify(_exhaustive)}`);
    }
  }

  return (
    <div className="grid h-full w-full grid-cols-1 place-items-center overflow-y-auto p-4">
      <SessionCard>{lines}</SessionCard>
    </div>
  );
}
