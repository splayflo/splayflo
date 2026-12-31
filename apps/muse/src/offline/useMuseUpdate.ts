import { useStore } from "@nanostores/react";
import type { FlowLeavePreparation } from "@splayflo/flow";
import type { AnyRouter } from "@tanstack/react-router";
import { atom } from "nanostores";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { markMuseUpdateHistoryEntry } from "@/router/museBrowserHistory";
import { museSession } from "@/session/museSession";
import { launchMuseUpdate, MUSE_UPDATE_DEADLINE_MS } from "./launchMuseUpdate";
import { $museReleaseWorker } from "./museOfflineReadiness";
import type { MuseUpdateOffer } from "./registerMuseWorker";

const $noOffer = atom<MuseUpdateOffer | null>(null);
const $dismissedBuild = atom<string | null>(null);
const MODAL_SURFACES = [
  '[aria-modal="true"]',
  '[data-slot="dialog-content"][data-state="open"]',
  '[data-slot="sheet-content"][data-state="open"]',
  '[data-slot="inline-expand-pop"]',
  '[data-slot="canvas-drawer"]',
].join(", ");

function modalOwnsFocus(): boolean {
  for (const surface of document.querySelectorAll(MODAL_SURFACES)) {
    if (surface.closest('[hidden], [inert], [data-state="closed"]')) {
      continue;
    }
    if (
      surface.getAttribute("data-slot") !== "inline-expand-pop" ||
      surface.querySelector('[data-slot="markdown-editor"]')
    ) {
      return true;
    }
  }
  return Array.from(document.querySelectorAll("dialog[open]")).some((dialog) =>
    dialog.matches(":modal")
  );
}

function useModalSuppression(enabled: boolean, cancel: () => void): boolean {
  const [blocked, setBlocked] = useState(false);
  useLayoutEffect(() => {
    if (!enabled) {
      return;
    }
    const check = () => {
      const modal = modalOwnsFocus();
      setBlocked(modal);
      if (modal) {
        cancel();
      }
    };
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["aria-modal", "data-state", "hidden", "inert", "open"],
    });
    return () => observer.disconnect();
  }, [enabled, cancel]);
  return enabled && blocked;
}

type ActiveUpdate = {
  controller: AbortController;
  preparation: FlowLeavePreparation;
};

export function useMuseUpdate(
  router: AnyRouter,
  canvasId: string,
  enabled: boolean,
  canLeaveRoute: () => boolean
) {
  const worker = useStore($museReleaseWorker);
  const offer = useStore(worker?.$offer ?? $noOffer);
  const privatelyMasked = useStore(museSession.$privateMasked);
  const preparation = useRef<FlowLeavePreparation | null>(null);
  const [handle, setHandle] = useState<FlowLeavePreparation | null>(null);
  const running = useRef<ActiveUpdate | null>(null);
  const [busy, setBusy] = useState(false);
  const dismissed = useStore($dismissedBuild);
  const [failure, setFailure] = useState<{
    offer: MuseUpdateOffer;
    href: string;
    message: string;
  } | null>(null);

  const cancel = useCallback(() => running.current?.controller.abort(), []);
  const isUpdating = useCallback(() => running.current !== null, []);
  const onPreparation = useCallback(
    (next: FlowLeavePreparation | null) => {
      if (running.current && running.current.preparation !== next) {
        cancel();
      }
      preparation.current = next;
      setHandle(next);
    },
    [cancel]
  );

  useLayoutEffect(() => {
    const stopLoads = router.subscribe("onBeforeLoad", cancel);
    const stopHistory = router.history.subscribe(cancel);
    const stopSession = museSession.$privateMasked.listen((masked) => {
      if (masked) {
        cancel();
      }
    });
    window.addEventListener("pagehide", cancel);
    return () => {
      stopLoads();
      stopHistory();
      stopSession();
      window.removeEventListener("pagehide", cancel);
      cancel();
    };
  }, [canvasId, router, cancel]);

  const eligible = enabled && !privatelyMasked && handle?.canvasId === canvasId;
  useLayoutEffect(() => {
    if (!eligible) {
      cancel();
    }
  }, [eligible, cancel]);
  const offered = offer !== null && offer.targetBuildId !== dismissed;
  const modalBlocked = useModalSuppression(
    eligible && (offered || busy),
    cancel
  );
  const visible = eligible && !modalBlocked && (offered || busy);

  function later(): void {
    if (worker && offer && worker.isCurrentOffer(offer)) {
      $dismissedBuild.set(offer.targetBuildId);
      const stop = worker.$offer.listen((replacement) => {
        if (replacement && replacement.targetBuildId !== offer.targetBuildId) {
          stop();
          $dismissedBuild.set(null);
        }
      });
      setFailure(null);
    }
  }

  async function update(): Promise<void> {
    if (
      running.current !== null ||
      !visible ||
      !worker ||
      !offer ||
      !handle ||
      modalOwnsFocus() ||
      preparation.current !== handle ||
      !canLeaveRoute()
    ) {
      return;
    }
    const auth = museSession.captureAuthAttempt();
    if (auth === null || museSession.$privateMasked.get()) {
      return;
    }
    const href = window.location.href;
    markMuseUpdateHistoryEntry(router.history, href);
    const entry = router.history.location.state;
    const attempt = { controller: new AbortController(), preparation: handle };
    const { signal } = attempt.controller;
    const isCurrent = () =>
      running.current === attempt &&
      preparation.current === handle &&
      window.location.href === href &&
      router.history.location.state === entry &&
      !router.state.isLoading &&
      canLeaveRoute() &&
      !modalOwnsFocus() &&
      !document.body.hasAttribute("data-muse-private-masked") &&
      !museSession.$privateMasked.get() &&
      museSession.captureAuthAttempt() === auth &&
      !auth.signal.aborted;
    const deadline = setTimeout(() => {
      attempt.controller.abort(
        new DOMException(
          "The update took too long. Let pending work finish and try again.",
          "TimeoutError"
        )
      );
    }, MUSE_UPDATE_DEADLINE_MS);
    running.current = attempt;
    auth.signal.addEventListener("abort", cancel, { once: true });
    let reserving = false;
    const stopOffer = worker.$offer.listen(() => {
      if (
        !(worker.controls(offer) && (reserving || worker.isCurrentOffer(offer)))
      ) {
        cancel();
      }
    });
    setBusy(true);
    setFailure(null);
    try {
      await launchMuseUpdate(
        {
          offer,
          worker,
          preparation: handle,
          session: museSession,
          auth,
          href,
          isCurrent,
          onReserveStart: () => {
            reserving = true;
          },
        },
        signal
      );
      // Keep the lease/input fence held through the reload's pagehide.
    } catch (error) {
      if (running.current === attempt) {
        if (!signal.aborted || signal.reason?.name === "TimeoutError") {
          setFailure({
            offer,
            href,
            message:
              error instanceof Error
                ? error.message
                : "The update could not finish. Try again.",
          });
        }
        attempt.controller.abort();
        running.current = null;
        setBusy(false);
        if (!worker.isCurrentOffer(offer)) {
          worker.checkForUpdate();
        }
      }
    } finally {
      clearTimeout(deadline);
      stopOffer();
      auth.signal.removeEventListener("abort", cancel);
    }
  }

  return {
    onPreparation: worker ? onPreparation : undefined,
    busy,
    visible,
    suppressed: !eligible || modalBlocked,
    failure:
      failure?.offer === offer && failure?.href === window.location.href
        ? failure.message
        : null,
    update,
    later,
    cancel,
    isUpdating,
  };
}
