import { type RouterHistory, RouterProvider } from "@tanstack/react-router";
import * as React from "react";
import {
  OpeningCanvasesScreen,
  OpeningCanvasesStatus,
} from "@/components/CanvasArrival/OpeningCanvasesScreen";
import { createMuseOfflineReader } from "@/flowStorage/museStorage";
import type { MuseLaunchAttempt } from "@/offline/museLaunchAttempt";
import { createMuseRouter } from "@/router/createMuseRouter";
import type { LocalReaderAdmission, MuseSession } from "@/session/types";

/** The router mounts once the current attempt holds and has rechecked the saved copy. */
export function MuseOfflineReader({
  reader,
  session,
  history,
  launch,
  createStorage = createMuseOfflineReader,
}: {
  reader: LocalReaderAdmission;
  session: MuseSession;
  history: RouterHistory;
  launch?: MuseLaunchAttempt;
  createStorage?: typeof createMuseOfflineReader;
}) {
  type OpenRouter = ReturnType<typeof createMuseRouter>;
  const [opened, setOpened] = React.useState<{
    reader: LocalReaderAdmission;
    router: OpenRouter;
  } | null>(null);

  React.useEffect(() => {
    if (reader.signal.aborted) {
      return;
    }
    const controller = new AbortController();
    const storage = createStorage(reader, session, controller.signal);
    let router: OpenRouter | undefined;
    const close = () => {
      if (!controller.signal.aborted) {
        controller.abort();
        storage.close();
        router?.cancelMatches();
      }
    };
    reader.signal.addEventListener("abort", close, { once: true });
    const open = async () => {
      await storage.canvases.list();
      controller.signal.throwIfAborted();
      const current = await session.isCurrentLocalReader(reader);
      controller.signal.throwIfAborted();
      if (!current) {
        close();
        session.invalidateLocalReader(reader);
        return;
      }
      router = createMuseRouter({
        storage,
        history,
        launch,
        localOnly: true,
        savedReader: {
          person: reader.person,
          signal: controller.signal,
          onRetry: () => {
            session.retry().catch(console.error);
          },
        },
      });
      setOpened({ reader, router });
    };
    open().catch(() => {
      if (!controller.signal.aborted) {
        close();
        session.invalidateLocalReader(reader);
      }
    });
    return () => {
      reader.signal.removeEventListener("abort", close);
      close();
    };
  }, [reader, session, history, launch, createStorage]);

  if (opened?.reader !== reader || reader.signal.aborted) {
    return <OpeningCanvasesStatus />;
  }
  return (
    <>
      <RouterProvider router={opened.router} />
      <OpeningCanvasesScreen router={opened.router} />
    </>
  );
}
