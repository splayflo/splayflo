import { useStore } from "@nanostores/react";
import {
  ABSENT_FINGERPRINT,
  type CanvasListEntry,
  CanvasListUnreadable,
  CanvasReadOnlyNotice,
  CanvasSwitcher,
  CanvasUnreadable,
  closeFlowCanvas,
  FlowEditor,
  type FlowEditorControls,
  FlowPromptRecoveryProvider,
  type FlowStorage,
  type LoadedCanvas,
  type MediaRef,
  needsCatalogForMigration,
  publishKindTitles,
  publishNameAdapter,
  publishOutputLabels,
  resetFlowEphemera,
  useFlowStorage,
  useModelCatalog,
} from "@splayflo/flow";
import {
  $llmMock,
  CanvasHelpOverlay,
  CanvasMark,
  CanvasNotices,
  CanvasOrb,
  canvasThemeStore,
  cn,
  familyForSchemeId,
  getCanvasThemeFamily,
  hydrateLlmMockFromLocation,
  isCanvasSchemeId,
  resolveCanvasScheme,
  STARFIELD_PARAMS,
  starFieldLayers,
  toast,
  useResolvedAppTheme,
} from "@splayflo/uikit";
import {
  createFileRoute,
  redirect,
  useNavigate,
  useRouter,
  useRouterState,
} from "@tanstack/react-router";
import type { Node } from "@xyflow/react";
import * as React from "react";
import { AgentActivityPanel } from "@/agentAccess/AgentActivityPanel";
import { createAgentOwnerApi } from "@/agentAccess/createAgentOwnerApi";
import { useMusePromptRecovery } from "@/agentAccess/promptRecovery/useMusePromptRecovery";
import { ShareAgentDialog } from "@/agentAccess/ShareAgentDialog";
import { describeCanvasExport } from "@/canvasExport/describeCanvasExport";
import { downloadSink } from "@/canvasExport/downloadSink";
import { exportCanvas } from "@/canvasExport/exportCanvas";
import { openExportSink } from "@/canvasExport/openExportSink";
import { assertCanvasLoadActive } from "@/canvasRoutes/assertCanvasLoadActive";
import { CANVAS_DELETED_TEXT } from "@/canvasRoutes/constants";
import type {
  MuseCanvasRouteContext,
  MuseCanvasRouteData,
} from "@/canvasRoutes/types";
import { watchCanvasDeleted } from "@/canvasRoutes/watchCanvasDeleted";
import { DeletedCanvases } from "@/canvasVersions/DeletedCanvases";
import { museRestoreNotices } from "@/canvasVersions/museRestoreNotices";
import { showVersionsSavedToast } from "@/canvasVersions/showVersionsSavedToast";
import { VersionsPanel } from "@/canvasVersions/VersionsPanel";
import { VERSIONS_ACTION_LABEL } from "@/canvasVersions/VersionsPanel/constants";
import { $versionsPanel } from "@/canvasVersions/versionsPanelState";
import {
  CanvasWaitingScreen,
  CopyOnlyNotice,
  SyncWorldNotice,
} from "@/components/CanvasArrival";
import { CanvasImport } from "@/components/CanvasImport";
import { IMPORT_CANVAS_LABEL } from "@/components/CanvasImport/constants";
import { CanvasSaveStatusDot } from "@/components/CanvasSaveStatusDot";
import { API_BASE } from "@/components/Flow/apiBase";
import { createMuseFlowRegistry } from "@/components/Flow/flowRegistry";
import { GenerationNotice } from "@/components/Flow/GenerationNotice";
import { helpContent } from "@/components/Flow/help/helpContent";
import { readHelpDevice } from "@/components/Flow/help/readHelpDevice";
import { createMuseGenerativeAdapter } from "@/components/Flow/media/museGenerativeAdapter";
import { museNotify } from "@/components/Flow/museNotify";
import { museNameAdapter } from "@/components/Flow/naming/museNameAdapter";
import { ProviderCatalog } from "@/components/Flow/ProviderCatalog";
import { SavedMediaPreview } from "@/components/Flow/SavedMediaPreview/SavedMediaPreview";
import {
  GenerationUpgradeNotice,
  useGenerationAttentionMenu,
} from "@/components/GenerationAttention/GenerationAttention";
import { LegacyQuestionScreen } from "@/components/LegacyQuestion";
import { MOVE_LEGACY_ACTION_LABEL } from "@/components/LegacyQuestion/constants";
import { SessionCard } from "@/components/Session/SessionCard";
import { useDismissUnsavedLeaveToast } from "@/components/Session/useDismissUnsavedLeaveToast";
import { startSignOut } from "@/components/SignOut";
import {
  museGenerationTransport,
  museStorage,
} from "@/flowStorage/museStorage";
import { museLegacy } from "@/legacy/museLegacy";
import { MuseUpdateInvitation } from "@/offline/MuseUpdateInvitation";
import {
  $museOfflineReady,
  setMuseOfflineSettingsOpen,
} from "@/offline/museOfflineReadiness";
import { useMuseUpdate } from "@/offline/useMuseUpdate";
import { accountLabel } from "@/session/accountLabel";
import { SAVE_WAIT_MS } from "@/session/constants";
import { idleWithin } from "@/session/idleWithin";
import { museSession } from "@/session/museSession";
import { orbAccount } from "@/session/orbAccount";
import { personHeaders } from "@/session/personHeaders";
import { museSignOut } from "@/signOut/museSignOut";
import { socketZonesStore } from "@/socketZones/socketZonesStore";

/**
 * While this browser holds canvases from before sync that the person has not
 * answered for (`museLegacy.pending()`), the first sign-in question shows,
 * whatever the id, and nothing is opened, recorded or redirected (sync spec
 * §12, "The routes"). Then it opens a listed canvas with its stored snapshot
 * and that snapshot's fingerprint, once the person's list is current or
 * answered from this device's copy. An id a current list lacks
 * redirects to `/flow`; one a list answered from the copy lacks, any id
 * while the list has not arrived (`unknown`), and a canvas whose `load`
 * answers `waiting` show "Waiting for this canvas…", which checks again as
 * it may arrive. A list or snapshot that cannot be read is shown as an
 * error, and nothing writes it (D12). A canvas not shown is not recorded as
 * the last one opened.
 */
export async function loadFlowCanvas({
  abortController,
  context,
  params,
}: {
  abortController?: AbortController;
  context: Pick<MuseCanvasRouteContext, "storage" | "localOnly" | "launch">;
  params: { canvasId: string };
}): Promise<Exclude<MuseCanvasRouteData, { kind: "not-arrived" }>> {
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
      // No entry can be found in a list that has not arrived.
      return { kind: "waiting" };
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
  const entry = list.find((item) => item.id === params.canvasId);

  if (entry === undefined) {
    if (currency === "current") {
      if (launch?.isOpeningCanvas(params.canvasId)) {
        return { kind: "canvas-unavailable", list };
      }
      throw redirect({ to: "/flow" });
    }
    return { kind: "waiting" };
  }

  const loaded = await canvases.load(params.canvasId);
  checkActive();
  if (currency === "current" && launch?.isOpeningCanvas(params.canvasId)) {
    const currentList = await canvases.rebuildList();
    checkActive();
    if (!currentList.some(({ id }) => id === params.canvasId)) {
      return { kind: "canvas-unavailable", list: currentList };
    }
  }
  let canvas: LoadedCanvas;
  switch (loaded.kind) {
    case "unreadable":
      return {
        kind: "canvas-unreadable",
        canvas: entry,
        reason: loaded.reason,
        list,
      };
    case "waiting":
      return { kind: "waiting" };
    case "absent":
      if (localOnly) {
        return { kind: "waiting" };
      }
      // A listed canvas can have no snapshot (an old blank canvas, or a
      // remove that stopped part-way): it opens empty, with the absent
      // fingerprint.
      canvas = {
        snapshot: { nodes: [], edges: [], viewport: null },
        fingerprint: ABSENT_FINGERPRINT,
      };
      break;
    case "present":
      canvas = loaded.value;
      break;
    default: {
      const _exhaustive: never = loaded;
      throw new Error(`Unhandled load answer: ${JSON.stringify(_exhaustive)}`);
    }
  }

  if (!localOnly) {
    await canvases.setLastOpened(params.canvasId);
    checkActive();
  }

  return { kind: "canvas", ...canvas, list };
}

/**
 * The switcher's list on the waiting screen, which has none: its drawer
 * reads the list itself when it opens. One array, so the drawer's own read
 * is kept across renders.
 */
const NO_LISTED_CANVASES: CanvasListEntry[] = [];

/**
 * The job routes Import canvas sends a replaced canvas's cancels through
 * (sync spec §12, Import step 3): one each, not retried. Building the
 * adapter opens nothing.
 */
const importJobs = createMuseGenerativeAdapter().jobs;

/** The browser's own word on the connection, as the storage reads it: a restore asked offline is refused at once. */
const browserOnline = () => navigator.onLine;

/**
 * Export the open canvas from `storage.canvases.readForExport` into a
 * folder that Import canvas can read (`src/canvasExport/`).
 */
function exportOpenCanvas(canvasId: string, storage: FlowStorage): void {
  exportCanvas({
    canvasId,
    storage,
    idle: () => idleWithin(storage.idle, SAVE_WAIT_MS),
    openSink: () =>
      openExportSink(
        window,
        downloadSink(
          document,
          (ms) => new Promise((resolve) => setTimeout(resolve, ms))
        )
      ),
    origin: window.location.origin,
    now: () => new Date(),
  }).then(
    (summary) => {
      if (summary !== null) {
        const { tone, title, description } = describeCanvasExport(summary);
        toast[tone](title, { description });
      }
    },
    (error: unknown) => {
      toast.error("Export failed", {
        description: error instanceof Error ? error.message : String(error),
      });
    }
  );
}

export const Route = createFileRoute("/flow/$canvasId")({
  // Blocking, so `router.invalidate()` waits for the new data. gcTime 0, so
  // coming back to a canvas never mounts a cached copy. shouldReload false,
  // so navigating to the canvas already open does not load it again.
  loader: { handler: loadFlowCanvas, staleReloadMode: "blocking" },
  gcTime: 0,
  shouldReload: false,
  component: FlowCanvasRoute,
});

function FlowCanvasRoute() {
  const generationAttention = useGenerationAttentionMenu();
  const { canvasId } = Route.useParams();
  const data = Route.useLoaderData();
  const navigate = useNavigate();
  const router = useRouter();
  const loading = useRouterState({ select: (state) => state.isLoading });
  const { localOnly, savedReader, launch } = Route.useRouteContext();
  const sync = Route.useRouteContext({
    select: (context) => context.storage.sync,
  });
  // The waiting screen's check: the loader again, which opens the canvas,
  // redirects, or keeps waiting.
  const checkArrival = React.useCallback(() => router.invalidate(), [router]);
  // A canvas deleted on another device or tab (sync spec §12): where it is
  // open, it closes in place (its editor unmounts; its save already
  // rejects) and says so, and the tab goes to /flow once its list no longer
  // names the canvas, which /flow would otherwise open again.
  const syncedStorage = Route.useRouteContext({
    select: (context) => context.storage,
  });
  const [initialLaunchReady, setInitialLaunchReady] = React.useState(false);
  const onCanvasReady = React.useCallback(() => {
    if (!launch?.isOpeningCanvas(canvasId)) {
      return;
    }
    if (localOnly || data.kind !== "canvas") {
      launch.canvasReady(canvasId);
      setInitialLaunchReady(true);
      return;
    }
    // A deletion can land before the route's subscription mounts. Confirm
    // the graph still belongs to a listed canvas before releasing recovery.
    syncedStorage.canvases
      .rebuildList()
      .then((entries) => {
        if (launch.isOpeningCanvas(canvasId)) {
          if (entries.some(({ id }) => id === canvasId)) {
            launch.canvasReady(canvasId);
            setInitialLaunchReady(true);
          } else {
            return checkArrival();
          }
        }
      })
      .catch(console.error);
  }, [canvasId, checkArrival, data.kind, launch, localOnly, syncedStorage]);
  React.useLayoutEffect(() => {
    if (data.kind === "canvas-unavailable" || data.kind === "question") {
      onCanvasReady();
    }
  }, [data.kind, onCanvasReady]);
  React.useEffect(() => {
    if (localOnly || data.kind === "canvas-unavailable") {
      return;
    }
    return watchCanvasDeleted(syncedStorage, canvasId, {
      deleted: () => {
        closeFlowCanvas(canvasId);
        toast.info(CANVAS_DELETED_TEXT);
      },
      unlisted: () => {
        if (launch?.isOpeningCanvas(canvasId)) {
          checkArrival().catch(console.error);
        } else {
          navigate({ to: "/flow" });
        }
      },
    });
  }, [
    canvasId,
    checkArrival,
    data.kind,
    launch,
    localOnly,
    navigate,
    syncedStorage,
  ]);
  // The canvas drawer's open state, held here so the note's "Canvas list"
  // can open it.
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  // The note after a reconnect (versions spec §8). "Versions" opens the
  // canvas's panel ($versionsPanel), going to that canvas when it is not the
  // one open when it is pressed.
  React.useEffect(() => {
    if (localOnly) {
      return;
    }
    return sync.onVersionsSaved((saved) => {
      showVersionsSavedToast(saved, {
        openCanvasId: canvasId,
        openVersions: (versionsCanvasId) => {
          $versionsPanel.set(versionsCanvasId);
          if (
            !router.matchRoute({
              to: "/flow/$canvasId",
              params: { canvasId: versionsCanvasId },
            })
          ) {
            navigate({
              to: "/flow/$canvasId",
              params: { canvasId: versionsCanvasId },
            });
          }
        },
        openDrawer: () => setDrawerOpen(true),
      });
    });
  }, [canvasId, localOnly, navigate, router, sync]);
  // The Versions panel (versions spec §8) is open for this canvas while the
  // atom names it. Leaving the canvas closes it, so coming back does not
  // open it again; the note's "Versions" names the canvas it goes to first.
  const versionsPanel = useStore($versionsPanel);
  const socketZones = useStore(socketZonesStore) === "on";
  React.useEffect(
    () => () => {
      if ($versionsPanel.get() === canvasId) {
        $versionsPanel.set(null);
      }
    },
    [canvasId]
  );
  // A restore of the open canvas from another device or tab (versions spec
  // §8). The editor calls this inside Yjs's afterAllTransactions, where a
  // throw would skip the document's other listeners: it is caught here.
  const onRestored = React.useCallback(
    (restoredAt: number) => {
      try {
        museRestoreNotices.notice(canvasId, restoredAt);
      } catch (error) {
        console.error("muse: the restore notice failed:", error);
      }
    },
    [canvasId]
  );
  // Part of FlowEditor's key, per canvas id: the route component outlives a
  // change of canvas (remountDeps is unset), so one canvas's reloads never
  // remount another's editor.
  const [reloads, setReloads] = React.useState<Record<string, number>>({});
  const onStale = React.useCallback(async () => {
    // The loader is blocking, so this waits for the reloaded canvas; a
    // canvas no longer listed redirects instead.
    await router.invalidate();
    if (router.matchRoute({ to: "/flow/$canvasId", params: { canvasId } })) {
      setReloads((current) => ({
        ...current,
        [canvasId]: (current[canvasId] ?? 0) + 1,
      }));
    }
  }, [canvasId, router]);
  const generationState = useStore(museGenerationTransport.$state);
  const sunoSession =
    generationState.kind === "server" && !localOnly
      ? museGenerationTransport.sunoCatalogSession()
      : null;
  const tabPerson = useStore(museSession.$tabPerson);
  const liveSession = useStore(museSession.$state);
  const { defaultHost, isLoading, providerMode } = useModelCatalog({
    baseUrl: API_BASE,
    personId: tabPerson?.id,
    museOwner:
      liveSession.kind === "signed-in" &&
      liveSession.me.id === tabPerson?.id &&
      (liveSession.me.role === "admin" ||
        import.meta.env.PUBLIC_MUSE_LOCAL_AUTH === "1"),
    localOnly,
    mock: useStore($llmMock),
    sunoAudio: sunoSession
      ? {
          scope: [
            sunoSession.personId,
            sunoSession.world,
            sunoSession.storeId,
            String(sunoSession.catalogRevision),
          ],
          headers: personHeaders(sunoSession.personId),
          signal: sunoSession.signal,
        }
      : undefined,
  });
  // Keep the first settled catalog available to legacy migrations during refresh.
  const [catalogReady, setCatalogReady] = React.useState(false);
  // Switching samples changes the catalog query. Keep only the disconnected
  // presentation mounted while it loads, never a previous grant or live mode.
  const [lastDisconnected, setLastDisconnected] = React.useState<
    "mock-only" | "unconfigured"
  >();
  React.useEffect(() => {
    if (!isLoading) {
      setCatalogReady(true);
      setLastDisconnected(
        providerMode === "mock-only" || providerMode === "unconfigured"
          ? providerMode
          : undefined
      );
    }
  }, [isLoading, providerMode]);
  const displayMode =
    providerMode ?? (isLoading ? lastDisconnected : undefined);
  useDismissUnsavedLeaveToast(canvasId);
  const storage = useFlowStorage();
  const { media } = storage;
  const readerCanvasId = localOnly ? canvasId : undefined;
  const [preview, setPreview] = React.useState<{
    canvasId: string;
    ref: MediaRef;
  } | null>(null);
  React.useEffect(() => setPreview(null), [canvasId]);
  // One storage per app, so `media` and the registry keep their identity.
  const registry = React.useMemo(() => {
    if (readerCanvasId !== undefined) {
      return createMuseFlowRegistry({
        media,
        localReader: {
          onInspectSavedMedia: (ref) =>
            setPreview({ canvasId: readerCanvasId, ref }),
        },
      });
    }
    return createMuseFlowRegistry({
      media,
      generation:
        storage === museStorage
          ? {
              ...museGenerationTransport,
              outbox: museStorage.generation.outbox,
            }
          : undefined,
    });
  }, [media, readerCanvasId, storage]);

  // A canvas delete from the switcher asks before it takes a node's page down.
  const takedownOf = React.useCallback(
    (node: Node) => registry.definitions.get(node.type ?? "")?.takedown,
    [registry]
  );

  React.useEffect(() => {
    publishKindTitles(registry);
    publishOutputLabels(registry);
    publishNameAdapter(localOnly ? null : museNameAdapter);
    return () => publishNameAdapter(null);
  }, [registry, localOnly]);

  const mode = useResolvedAppTheme();
  useStore(canvasThemeStore);
  const family = getCanvasThemeFamily();
  const scheme = resolveCanvasScheme(family, mode);

  const [helpOpen, setHelpOpen] = React.useState(false);
  const [providersOpen, setProvidersOpen] = React.useState(false);
  // Where an open node's panel renders (the chat's conversation): beside the
  // stage, so the canvas and its chrome narrow instead of being covered.
  const [panelHost, setPanelHost] = React.useState<HTMLElement | null>(null);

  const canvasReadOnly = localOnly || museGenerationTransport.isReadOnly();
  const syncScope = useStore(sync.$status);
  const [verifiedAgentStore, setVerifiedAgentStore] = React.useState<
    string | null
  >(null);
  React.useEffect(() => {
    if (
      syncScope.caughtUp &&
      syncScope.world.kind === "ok" &&
      syncScope.announcedScope?.world === syncScope.world.name
    ) {
      setVerifiedAgentStore(syncScope.announcedScope.storeId);
    }
  }, [syncScope]);
  const agentStoreId =
    syncScope.world.kind === "ok" &&
    syncScope.world.name === syncScope.announcedScope?.world &&
    syncScope.announcedScope.storeId === verifiedAgentStore
      ? verifiedAgentStore
      : null;
  const agentApi = React.useMemo(
    () =>
      tabPerson === null || tabPerson.development
        ? null
        : createAgentOwnerApi({
            personId: tabPerson.id,
            storeId: agentStoreId,
            session: museSession,
          }),
    [agentStoreId, tabPerson]
  );
  const [agentSurface, setAgentSurface] = React.useState<{
    canvasId: string;
    kind: "share" | "activity";
  } | null>(null);
  const agentControls = React.useRef<FlowEditorControls | null>(null);
  const { connect: connectPromptRecovery, notice: promptRecoveryNotice } =
    useMusePromptRecovery({
      storage: syncedStorage,
      canvasId,
      personId: tabPerson?.id ?? null,
      storeId: agentStoreId,
      ownerApi: localOnly ? null : agentApi,
    });
  const onEditorControls = React.useCallback(
    (controls: FlowEditorControls | null) => {
      agentControls.current = controls;
      connectPromptRecovery(controls);
    },
    [connectPromptRecovery]
  );
  const orbTrigger = React.useRef<HTMLButtonElement>(null);
  const providerTrigger = React.useRef<HTMLButtonElement>(null);
  const openedFromNotice = React.useRef(false);
  const openProviders = (source: "notice" | "settings") => {
    openedFromNotice.current = source === "notice";
    setProvidersOpen(true);
  };
  const availableOffline = useStore($museOfflineReady);

  // The orb offers the move while this browser holds canvases from before
  // sync, read again after every load (a move ends it).
  const [legacyPresent, setLegacyPresent] = React.useState(false);
  React.useEffect(() => {
    if (localOnly || data.kind === "question") {
      return;
    }
    let current = true;
    museLegacy.present().then((present) => {
      if (current) {
        setLegacyPresent(present);
      }
    });
    return () => {
      current = false;
    };
  }, [data, localOnly]);
  // Import canvas's hidden file input, which the orb's action clicks.
  const importInput = React.useRef<HTMLInputElement>(null);
  const importIntent = React.useRef<
    { forcePrivateCopy?: boolean; recoveryCanvasId?: string } | undefined
  >(undefined);
  const takeImportIntent = React.useCallback(() => {
    const choice = importIntent.current;
    importIntent.current = undefined;
    return choice;
  }, []);
  // An import under the id open here is a Replace of this canvas, which the
  // adoption reopened in place and the editor's own reload loads: a
  // navigation to it would start a second load beside that one, and their
  // two view transitions overlap (the first is skipped and its promise left
  // unhandled: "Transition was skipped").
  const openImported = React.useCallback(
    async (importedId: string) => {
      if (importedId !== canvasId) {
        await navigate({
          to: "/flow/$canvasId",
          params: { canvasId: importedId },
        });
      }
    },
    [canvasId, navigate]
  );
  // The orb's "Move this browser's canvases": the move's screen in place of
  // the canvas until it ends, then the canvas loaded afresh.
  const [movingFromOrb, setMovingFromOrb] = React.useState(false);
  const [importing, setImporting] = React.useState(false);
  const importRunning = React.useRef(false);
  const onImportRunning = React.useCallback((running: boolean) => {
    importRunning.current = running;
    setImporting(running);
  }, []);
  const showingCanvas = data.kind === "canvas" && !movingFromOrb;
  const editorOpen = !localOnly && showingCanvas;
  const canvasTitle =
    data.kind === "canvas"
      ? (data.list.find((entry) => entry.id === canvasId)?.name ?? "")
      : "";
  const linkedConnection = useRouterState({
    select: (state) =>
      new URLSearchParams(state.location.searchStr).get("agentConnection") ||
      undefined,
  });
  const agentScope = JSON.stringify([tabPerson?.id, agentStoreId, canvasId]);
  React.useEffect(() => {
    setAgentSurface(linkedConnection ? { canvasId, kind: "share" } : null);
  }, [canvasId, linkedConnection]);
  const initialCanvas = launch?.canvasId;
  const firstLaunchSettled =
    initialLaunchReady ||
    !initialCanvas ||
    !launch?.isOpeningCanvas(initialCanvas);
  const update = useMuseUpdate(
    router,
    canvasId,
    editorOpen && firstLaunchSettled && !loading && !importing,
    () => editorOpen && firstLaunchSettled && !importRunning.current
  );
  const canImport = React.useCallback(
    () => !(museGenerationTransport.isReadOnly() || update.isUpdating()),
    [update.isUpdating]
  );
  const endOrbMove = React.useCallback(async () => {
    await router.invalidate();
    setMovingFromOrb(false);
  }, [router]);
  // The canvas switcher stands aside for the list-unreadable screen, the
  // question and the orb's move. Its drawer closes then, so a "Canvas list"
  // pressed meanwhile (the note's) does not open it later, when the switcher
  // comes back.
  const switcherHidden =
    data.kind === "list-unreadable" ||
    data.kind === "question" ||
    movingFromOrb;
  if (switcherHidden && drawerOpen) {
    setDrawerOpen(false);
  }
  // The switcher's canvases, and the drawer's restored ones, open here.
  const openCanvas = React.useCallback(
    async (nextCanvasId: string) => {
      await navigate({
        to: "/flow/$canvasId",
        params: { canvasId: nextCanvasId },
      });
    },
    [navigate]
  );

  const starField = React.useMemo(
    () =>
      scheme.texture.kind === "stars"
        ? starFieldLayers(STARFIELD_PARAMS[mode])
        : null,
    [scheme, mode]
  );

  React.useEffect(() => {
    const hash = window.location.hash.replace("#", "");
    if (isCanvasSchemeId(hash)) {
      const linked = familyForSchemeId(hash);
      if (linked) {
        canvasThemeStore.set(linked);
      }
    }
  }, []);

  React.useEffect(() => {
    hydrateLlmMockFromLocation(new URL(window.location.href));
  }, []);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        !update.isUpdating() &&
        event.key === "k" &&
        (event.metaKey || event.ctrlKey) &&
        !(event.target instanceof HTMLInputElement) &&
        !(event.target instanceof HTMLTextAreaElement) &&
        !(event.target instanceof HTMLElement && event.target.isContentEditable)
      ) {
        event.preventDefault();
        setHelpOpen((value) => !value);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [update.isUpdating]);

  const gridColors =
    scheme.texture.kind === "grid"
      ? { minor: scheme.texture.minor, major: scheme.texture.major }
      : null;

  const content =
    // The question, or the move the orb started, in place of the canvas.
    data.kind === "question" || movingFromOrb ? (
      <LegacyQuestionScreen
        email={tabPerson ? accountLabel(tabPerson) : ""}
        legacy={museLegacy}
        onDone={movingFromOrb ? endOrbMove : checkArrival}
        start={movingFromOrb ? "move" : "ask"}
      />
    ) : data.kind === "canvas" ? (
      <FlowPromptRecoveryProvider value={promptRecoveryNotice}>
        <FlowEditor
          canvasId={canvasId}
          catalogDefaultHost={defaultHost}
          catalogReady={
            catalogReady || !data.snapshot.nodes.some(needsCatalogForMigration)
          }
          driftField={
            scheme.texture.kind === "drift" ? scheme.texture.spec : null
          }
          fingerprint={data.fingerprint}
          gridColors={gridColors}
          initialEdges={data.snapshot.edges}
          initialNodes={data.snapshot.nodes}
          initialViewport={data.snapshot.viewport}
          key={`${canvasId}:${reloads[canvasId] ?? 0}`}
          liveRemoteMotionReady={agentStoreId !== null}
          localOnly={localOnly}
          notify={museNotify}
          onCanvasReady={launch ? onCanvasReady : undefined}
          onEditorControls={
            agentApi === null || localOnly ? undefined : onEditorControls
          }
          onLeavePreparation={localOnly ? undefined : update.onPreparation}
          onResetEphemera={resetFlowEphemera}
          onRestored={localOnly ? undefined : onRestored}
          onStale={localOnly ? undefined : onStale}
          panelHost={localOnly ? undefined : panelHost}
          registry={registry}
          socketZones={socketZones}
          starField={starField}
          theme={mode}
        />
      </FlowPromptRecoveryProvider>
    ) : data.kind === "canvas-unavailable" ? (
      <div className="grid h-full w-full place-items-center p-4">
        <SessionCard>
          <h1 className="font-medium text-foreground">Canvas unavailable</h1>
          <p className="text-muted-foreground text-sm">
            This canvas is no longer available in this account.
          </p>
        </SessionCard>
      </div>
    ) : data.kind === "canvas-unreadable" ? (
      <CanvasUnreadable
        canvas={data.canvas}
        onDeleted={localOnly ? undefined : () => navigate({ to: "/flow" })}
        reason={data.reason}
      />
    ) : data.kind === "waiting" ? (
      <CanvasWaitingScreen
        canvasId={canvasId}
        localOnly={localOnly}
        onCheck={savedReader?.onRetry ?? checkArrival}
        sync={sync}
      />
    ) : (
      <CanvasListUnreadable
        onRebuilt={localOnly ? undefined : () => router.invalidate()}
        reason={data.reason}
      />
    );

  const notices = savedReader ? (
    data.kind === "canvas" ? (
      <CopyOnlyNotice localOnly onRetry={savedReader.onRetry} sync={sync} />
    ) : null
  ) : (
    <>
      <GenerationNotice
        inline={!showingCanvas}
        onOpenProviders={() => openProviders("notice")}
        providerMode={displayMode}
        providerTrigger={providerTrigger}
      />
      <GenerationUpgradeNotice inline={!showingCanvas} />
      <CanvasReadOnlyNotice
        canvasId={canvasId}
        readerMessage={
          generationState.kind === "reconnecting" &&
          museGenerationTransport.isReadOnlyAtOpen()
            ? "Read-only while Muse connects"
            : generationState.kind === "recovery"
              ? "This canvas is read-only"
              : undefined
        }
      />
      {/* The waiting screen shows the world notice itself. */}
      {showingCanvas ? (
        <>
          <SyncWorldNotice sync={sync} />
          <CopyOnlyNotice sync={sync} />
        </>
      ) : null}
    </>
  );

  // On the row, so the panel beside the stage takes the scheme's tokens; on
  // the stage too, where `.stage:where(.light)` and the scheme rules after it
  // must meet on one element, as before the row.
  const schemeClasses = cn(
    `scheme-${scheme.schemeId}`,
    mode === "light" && "light"
  );

  return (
    <div className={cn("flex h-full w-full", schemeClasses)}>
      <div
        className={cn("stage relative h-full min-w-0 flex-1", schemeClasses)}
      >
        {showingCanvas ? (
          content
        ) : (
          // Reserve the corners for the mark, switcher and settings. The card
          // can scroll beneath the notices, even on a short landscape screen.
          <div className="flex h-full flex-col py-16">
            <div
              className="flex max-h-1/2 shrink-0 flex-col items-center overflow-y-auto"
              inert={update.busy}
            >
              {notices}
            </div>
            <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto">
              {content}
            </div>
          </div>
        )}
        <div className="contents" inert={update.busy}>
          {switcherHidden ? null : (
            <CanvasSwitcher
              activeCanvasId={canvasId}
              drawerOpen={drawerOpen}
              footer={
                canvasReadOnly ? undefined : (
                  <DeletedCanvases
                    navigateToCanvas={openCanvas}
                    open={drawerOpen}
                    storage={syncedStorage}
                  />
                )
              }
              list={data.kind === "waiting" ? NO_LISTED_CANVASES : data.list}
              navigateToCanvas={openCanvas}
              notify={toast.error}
              onDrawerOpenChange={setDrawerOpen}
              readOnly={canvasReadOnly}
              takedownOf={localOnly ? undefined : takedownOf}
            />
          )}
          <CanvasMark />
          {showingCanvas ? <CanvasNotices>{notices}</CanvasNotices> : null}
          {localOnly ? null : <CanvasSaveStatusDot canvasId={canvasId} />}
          <CanvasOrb
            account={
              localOnly
                ? orbAccount(savedReader.person, null)
                : orbAccount(
                    tabPerson,
                    () => startSignOut(museSignOut),
                    availableOffline
                  )
            }
            actions={
              localOnly
                ? undefined
                : [
                    ...(generationAttention === null
                      ? []
                      : [generationAttention]),
                    {
                      label: "Models & providers",
                      onSelect: () => openProviders("settings"),
                    },
                    {
                      label: "Export canvas",
                      onSelect: () => exportOpenCanvas(canvasId, storage),
                    },
                    ...(canvasReadOnly
                      ? []
                      : [
                          {
                            label: IMPORT_CANVAS_LABEL,
                            onSelect: () => {
                              importIntent.current = undefined;
                              importInput.current?.click();
                            },
                          },
                        ]),
                    ...(data.kind === "canvas" && !movingFromOrb
                      ? [
                          {
                            label: VERSIONS_ACTION_LABEL,
                            onSelect: () => $versionsPanel.set(canvasId),
                          },
                          ...(agentApi === null
                            ? []
                            : [
                                {
                                  label: "Agent connections",
                                  onSelect: () =>
                                    setAgentSurface({
                                      canvasId,
                                      kind: "share",
                                    }),
                                },
                                {
                                  label: "Agent activity",
                                  onSelect: () =>
                                    setAgentSurface({
                                      canvasId,
                                      kind: "activity",
                                    }),
                                },
                              ]),
                        ]
                      : []),
                    ...(!canvasReadOnly &&
                    legacyPresent &&
                    data.kind !== "question" &&
                    !movingFromOrb
                      ? [
                          {
                            label: MOVE_LEGACY_ACTION_LABEL,
                            onSelect: () => setMovingFromOrb(true),
                          },
                        ]
                      : []),
                  ]
            }
            onOpenChange={localOnly ? undefined : setMuseOfflineSettingsOpen}
            onShowShortcuts={() => setHelpOpen(true)}
            socketZones={{
              enabled: socketZones,
              onChange: (enabled) =>
                socketZonesStore.set(enabled ? "on" : "off"),
            }}
            systemAction={
              !localOnly &&
              liveSession.kind === "signed-in" &&
              liveSession.me.role === "admin" &&
              Object.hasOwn(router.routesByPath, "/admin")
                ? {
                    label: "Administration",
                    onSelect: () => navigate({ href: "/admin" }),
                  }
                : undefined
            }
            triggerRef={orbTrigger}
          />
          {localOnly ? null : (
            <ProviderCatalog
              getTrigger={() => {
                const trigger = providerTrigger.current;
                return openedFromNotice.current &&
                  trigger?.isConnected &&
                  !trigger.closest("[inert]")
                  ? trigger
                  : orbTrigger.current;
              }}
              onOpenChange={setProvidersOpen}
              open={providersOpen}
              providerMode={displayMode}
            />
          )}
          {editorOpen && agentApi !== null ? (
            <React.Fragment key={agentScope}>
              <ShareAgentDialog
                api={agentApi}
                canvasId={canvasId}
                canvasUrl={`${window.location.origin}/flow/${encodeURIComponent(canvasId)}`}
                controls={agentControls}
                initialConnectionId={linkedConnection}
                key={linkedConnection ?? "connections"}
                onImportPrivateCopy={() => {
                  setAgentSurface(null);
                  importIntent.current = { forcePrivateCopy: true };
                  importInput.current?.click();
                }}
                onOpenChange={(open) => {
                  setAgentSurface(open ? { canvasId, kind: "share" } : null);
                  if (!open && linkedConnection) {
                    navigate({
                      to: "/flow/$canvasId",
                      params: { canvasId },
                      search: (previous) =>
                        Object.fromEntries(
                          Object.entries(previous).filter(
                            ([name]) => name !== "agentConnection"
                          )
                        ),
                      hash: true,
                      replace: true,
                      resetScroll: false,
                    });
                  }
                }}
                onRecoverFromExport={() => {
                  setAgentSurface(null);
                  importIntent.current = { recoveryCanvasId: canvasId };
                  importInput.current?.click();
                }}
                open={
                  agentSurface?.canvasId === canvasId &&
                  agentSurface.kind === "share"
                }
                scope={agentScope}
                storage={syncedStorage}
                trigger={orbTrigger}
              />
              <AgentActivityPanel
                api={agentApi}
                canvasId={canvasId}
                canvasTitle={canvasTitle}
                controls={agentControls}
                onOpenChange={(open) =>
                  setAgentSurface(open ? { canvasId, kind: "activity" } : null)
                }
                open={
                  agentSurface?.canvasId === canvasId &&
                  agentSurface.kind === "activity"
                }
                scope={agentScope}
                storage={syncedStorage}
                storeId={agentStoreId}
                trigger={orbTrigger}
              />
            </React.Fragment>
          ) : null}
          {localOnly ? null : (
            <CanvasImport
              cancelJob={(jobId) => importJobs.cancel(jobId)}
              canImport={canImport}
              inputRef={importInput}
              onImported={openImported}
              onRunningChange={onImportRunning}
              registry={registry}
              storage={syncedStorage}
              takeImportIntent={takeImportIntent}
            />
          )}
          {localOnly ? null : (
            <VersionsPanel
              agentApi={agentApi}
              canvasId={canvasId}
              canvasName={canvasTitle}
              isOnline={browserOnline}
              notices={museRestoreNotices}
              onOpenChange={(next) =>
                $versionsPanel.set(next ? canvasId : null)
              }
              // Over an open canvas only: the note's "Versions" can land on the
              // waiting screen, which has no name for the title.
              open={
                data.kind === "canvas" &&
                !movingFromOrb &&
                versionsPanel === canvasId
              }
              storage={syncedStorage}
            />
          )}
          {savedReader && data.kind === "canvas" ? (
            <SavedMediaPreview
              loadAsset={media.get}
              media={preview?.canvasId === canvasId ? preview.ref : null}
              onClose={() => setPreview(null)}
              signal={savedReader.signal}
            />
          ) : null}
          {helpOpen ? (
            <CanvasHelpOverlay
              onClose={() => setHelpOpen(false)}
              open
              {...helpContent(readHelpDevice())}
            />
          ) : null}
        </div>
        <MuseUpdateInvitation
          busy={update.busy}
          cancel={update.cancel}
          failure={update.failure}
          later={update.later}
          suppressed={update.suppressed}
          update={update.update}
          visible={update.visible}
        />
      </div>
      <div className="relative h-full shrink-0" ref={setPanelHost} />
    </div>
  );
}
