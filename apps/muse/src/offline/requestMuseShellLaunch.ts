import {
  isMuseShellBuildId,
  isMuseShellLaunch,
  isMuseShellObject,
  type MuseShellLaunchReply,
  type MuseShellLaunchRequest,
} from "./museShellProtocol";

const MESSAGE_DEADLINE_MS = 5000;

function decodeReply(data: unknown): MuseShellLaunchReply | null {
  if (!isMuseShellObject(data)) {
    return null;
  }
  if (data.ok === false) {
    return { ok: false };
  }
  if (data.ok !== true) {
    return null;
  }
  if (data.buildId === undefined && data.launch === undefined) {
    return { ok: true };
  }
  return isMuseShellBuildId(data.buildId) && isMuseShellLaunch(data.launch)
    ? { ok: true, buildId: data.buildId, launch: data.launch }
    : null;
}

export function requestMuseShellLaunch(
  worker: {
    postMessage(message: unknown, transfer: Transferable[]): void;
  } | null,
  request: MuseShellLaunchRequest,
  signal?: AbortSignal
): Promise<MuseShellLaunchReply | null> {
  if (!worker || signal?.aborted || typeof MessageChannel === "undefined") {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    const cancel = () => finish(null);
    const timer = setTimeout(cancel, MESSAGE_DEADLINE_MS);
    function finish(reply: MuseShellLaunchReply | null): void {
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
      port1.close();
      resolve(reply);
    }
    signal?.addEventListener("abort", cancel, { once: true });
    port1.onmessage = ({ data }: MessageEvent<unknown>) =>
      finish(decodeReply(data));
    port1.onmessageerror = cancel;
    try {
      worker.postMessage(request, [port2]);
    } catch {
      port2.close();
      cancel();
    }
  });
}
