import { useStore } from "@nanostores/react";
import {
  type CanvasListEntry,
  CanvasListUnreadable,
  NotCanvasWriterError,
  pickCanvasToOpen,
} from "@splayflo/flow";
import { AnimatePresence, Button, ExpandBlock } from "@splayflo/uikit";
import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import * as React from "react";
import { assertCanvasLoadActive } from "@/canvasRoutes/assertCanvasLoadActive";
import type {
  MuseCanvasRouteContext,
  MuseCanvasRouteData,
} from "@/canvasRoutes/types";
import { NotArrivedScreen } from "@/components/CanvasArrival";
import {
  GenerationUpgradeNotice,
  useGenerationAttentionMenu,
} from "@/components/GenerationAttention/GenerationAttention";
import { LegacyQuestionScreen } from "@/components/LegacyQuestion";
import { SignOutLink, startSignOut } from "@/components/SignOut";
import { museGenerationTransport } from "@/flowStorage/museStorage";
import { museLegacy } from "@/legacy/museLegacy";
import { accountLabel } from "@/session/accountLabel";
import { museSession } from "@/session/museSession";
import { museSignOut } from "@/signOut/museSignOut";

/**
 * While this browser holds canvases from before sync that the person has not
 * answered for (`museLegacy.pending()`), the first sign-in question shows,
 * and nothing is created or opened (sync spec §12, "The routes"). Then it
 * opens a canvas once the person's list is current, or answered from this
 * device's copy: the canvas this device opened
 * last while it is listed, otherwise the one edited last, otherwise, only
 * for a current list, a new "Canvas 1". A list that has not arrived
 * (`unknown`), and an empty one answered from the copy, show "Your canvases
 * have not arrived yet" and create nothing; an unreadable list is shown as
 * an error, and nothing is created over it either (D12).
 */
export async function loadFlowIndex({
  abortController,
  context,
}: {
  abortController?: AbortController;
  context: Pick<MuseCanvasRouteContext, "storage" | "localOnly" | "launch">;
}): Promise<
  Extract<
    MuseCanvasRouteData,
    { kind: "list-unreadable" | "not-arrived" | "question" }
  >
> {
  const { storage, localOnly, launch } = context;
  const checkActive = () =>
    assertCanvasLoadActive(launch?.signal, abortController?.signal);
  checkActive();
  const legacyPending = !localOnly && (await museLegacy.pending());
  checkActive();
  if (legacyPending) {
    return { kind: "question" };
  }
  const { canvases, sync } = storage;
  // Asked together, so the two share one wait: `list()` waits for the list
  // as `whenListCurrent()` does, and asked after an answer from the copy it
  // would wait the whole time again.
  const [currency, listed] = await Promise.all([
    localOnly ? "copy" : sync.whenListCurrent(),
    canvases.list(),
  ]);
  checkActive();
  let list: CanvasListEntry[];
  switch (listed.kind) {
    case "unreadable":
      return { kind: "list-unreadable", reason: listed.reason };
    case "unknown":
      return { kind: "not-arrived" };
    case "absent":
      list = [];
      break;
    case "present":
      list = listed.value;
      break;
    default: {
      const _exhaustive: never = listed;
      throw new Error(`Unhandled list answer: ${JSON.stringify(_exhaustive)}`);
    }
  }
  const lastOpened = await canvases.lastOpened();
  checkActive();
  let canvasId: string | null = null;
  if (localOnly) {
    const ordered = [...list].sort(
      (first, second) =>
        Number(second.id === lastOpened) - Number(first.id === lastOpened) ||
        second.editedAt - first.editedAt
    );
    for (const entry of ordered) {
      const loaded = await canvases.load(entry.id);
      checkActive();
      if (loaded.kind === "present") {
        canvasId = entry.id;
        break;
      }
    }
  } else {
    canvasId = pickCanvasToOpen(list, lastOpened);
  }
  if (canvasId === null) {
    if (currency !== "current") {
      return { kind: "not-arrived" };
    }
    try {
      canvasId = (await canvases.create()).id;
    } catch (error) {
      checkActive();
      if (error instanceof NotCanvasWriterError) {
        return { kind: "not-arrived", awaitingWriter: true };
      }
      throw error;
    }
    checkActive();
  }

  // `search: true` keeps the incoming query string (e.g. ?mockLlm=1), which
  // the canvas route reads on mount. Without it the redirect drops it.
  throw redirect({
    to: "/flow/$canvasId",
    params: { canvasId },
    search: true,
  });
}

export const Route = createFileRoute("/flow/")({
  loader: loadFlowIndex,
  component: FlowIndexRoute,
});

/**
 * Shown only when there is no canvas to open; otherwise the loader
 * redirects. None of its screens has the canvas's orb, so each carries the
 * way to sign out (`SignOutLink`, sync spec §12).
 */
function FlowIndexRoute() {
  const data = Route.useLoaderData();
  const { storage, localOnly, savedReader } = Route.useRouteContext();
  const router = useRouter();
  const person = useStore(museSession.$tabPerson);
  const generationAttention = useGenerationAttentionMenu();
  const awaitingWriter = data.kind === "not-arrived" && data.awaitingWriter;
  React.useEffect(() => {
    if (awaitingWriter) {
      // Subscribe also checks immediately in case negotiation finished during mount.
      return museGenerationTransport.$state.subscribe(() => {
        if (!museGenerationTransport.isReadOnly()) {
          router.invalidate();
        }
      });
    }
  }, [awaitingWriter, router]);

  let screen: React.ReactNode;
  if (data.kind === "question") {
    screen = (
      <LegacyQuestionScreen
        email={person ? accountLabel(person) : ""}
        legacy={museLegacy}
        onDone={() => router.invalidate()}
        start="ask"
      />
    );
  } else if (data.kind === "not-arrived") {
    screen = (
      <NotArrivedScreen
        localOnly={localOnly}
        onRetry={savedReader?.onRetry ?? (() => router.invalidate())}
        sync={storage.sync}
      />
    );
  } else {
    screen = (
      <CanvasListUnreadable
        onRebuilt={localOnly ? undefined : () => router.invalidate()}
        reason={data.reason}
      />
    );
  }
  return (
    <div className="flex h-full w-full flex-col overflow-y-auto">
      {localOnly ? null : <GenerationUpgradeNotice inline />}
      <div className="grid shrink-0 grow grid-cols-1">{screen}</div>
      {localOnly ? null : (
        <div className="flex shrink-0 flex-col items-end px-5">
          <AnimatePresence initial={false}>
            {generationAttention !== null ? (
              <ExpandBlock
                className="flex justify-end pb-3"
                containerClassName="max-w-full"
                key="attention"
              >
                <Button
                  className="h-auto min-h-10 max-w-full whitespace-normal py-2 leading-snug"
                  onClick={generationAttention.onSelect}
                  variant="outline"
                >
                  {generationAttention.label}
                </Button>
              </ExpandBlock>
            ) : null}
          </AnimatePresence>
          <SignOutLink
            onSignOut={() => startSignOut(museSignOut)}
            person={person}
          />
        </div>
      )}
    </div>
  );
}
