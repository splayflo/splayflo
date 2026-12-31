import * as React from "react";
import { CHAT_DRAFT_WRITE_MS } from "@/nodes/chat/constants";

/**
 * The message typed in a chat and not sent, kept on the node (`draft`, a
 * local key: per device, never synced) so it survives switching chats,
 * closing the panel and a reload. The box shows it at once; the node is
 * written `CHAT_DRAFT_WRITE_MS` after the last keystroke, and at once when
 * the panel's body unmounts (a switch, a close) and on `pagehide`, so every
 * keystroke does not schedule an autosave.
 */
export function useChatDraft(
  stored: string,
  write: (draft: string) => void,
  register?: (save: (signal: AbortSignal) => Promise<void>) => () => void,
  writeConfirmed?: (draft: string) => Promise<void>
): {
  draft: string;
  setDraft: (draft: string) => void;
  /** After a send: clears the box, unless the person typed on since. */
  clearIf: (sent: string) => void;
} {
  const [draft, setDraftState] = React.useState(stored);
  const current = React.useRef(stored);
  const pending = React.useRef<string | null>(null);
  const dirty = React.useRef(false);
  const revision = React.useRef(0);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const writeRef = React.useRef(write);
  writeRef.current = write;

  const flush = React.useCallback(() => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (pending.current !== null) {
      const value = pending.current;
      pending.current = null;
      writeRef.current(value);
    }
  }, []);

  React.useEffect(() => {
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [flush]);

  React.useLayoutEffect(
    () =>
      register?.(async (signal) => {
        if (!dirty.current || writeConfirmed === undefined) {
          return;
        }
        signal.throwIfAborted();
        const version = revision.current;
        const value = current.current;
        if (timer.current !== null) {
          clearTimeout(timer.current);
          timer.current = null;
        }
        try {
          await writeConfirmed(value);
        } catch {
          throw new Error(
            "Could not save the Chat draft. Check local saving, then try again."
          );
        }
        signal.throwIfAborted();
        if (revision.current !== version) {
          throw new Error(
            "The Chat draft changed while saving. Try updating again."
          );
        }
        pending.current = null;
        dirty.current = false;
      }),
    [register, writeConfirmed]
  );

  const setDraft = React.useCallback(
    (next: string) => {
      current.current = next;
      setDraftState(next);
      pending.current = next;
      dirty.current = true;
      revision.current += 1;
      if (timer.current !== null) {
        clearTimeout(timer.current);
      }
      timer.current = setTimeout(flush, CHAT_DRAFT_WRITE_MS);
    },
    [flush]
  );

  const clearIf = React.useCallback(
    (sent: string) => {
      if (current.current !== sent) {
        return;
      }
      current.current = "";
      setDraftState("");
      pending.current = "";
      dirty.current = true;
      revision.current += 1;
      flush();
    },
    [flush]
  );

  return { draft, setDraft, clearIf };
}
