import {
  builtPromptMarkdown,
  promptFragmentToMarkdown,
  promptFragmentToPlainText,
} from "@splayflo/uikit";
import type { Node } from "@xyflow/react";
import type * as Y from "yjs";
import { DATA_KEY } from "./canvasDocLayout";
import { withField } from "./withField";

type Prompt = {
  nodeId: string;
  key: string;
  fragment: Y.XmlFragment;
  /** The store string the fragment was built from ("" when it held none). */
  builtFrom: string;
  /** What the fragment derived to as built, and whether it is plain; read on its first change. */
  built: { plain: boolean; markdown: string } | null;
  /** The string its last change derived, or null while it reads as built. */
  lastDerived: string | null;
  /** Its fragment changed since it was built. */
  edited: boolean;
  /** Its derived-markdown updater waits in React Flow's queue. */
  queued: boolean;
};

export type PromptStrings = {
  /** A fragment the bridge just built from `value`, the node's store value. */
  built: (
    nodeId: string,
    key: string,
    fragment: Y.XmlFragment,
    value: unknown
  ) => void;
  /**
   * A fragment an undo, a redo or another writer put back. Returns the value
   * the restored store element takes for the key: the copy's when the prompt
   * was not edited since it was built, else its string; `undefined` leaves the
   * key out. A prompt it never saw whose copy holds no string (a node
   * received from another device) takes the markdown its fragment derives,
   * and is registered as built from it (sync spec §9). A prompt it knew,
   * put back by a remote transaction, is derived as typing is in
   * `afterTransaction`: the fragment is the other device's, and this
   * device's copy can be older.
   */
  restored: (
    nodeId: string,
    key: string,
    fragment: Y.XmlFragment,
    copyValue: unknown
  ) => unknown;
  /** Derives each prompt whose fragment `transaction` changed, and, for a remote one, each known prompt it put back. */
  afterTransaction: (transaction: Y.Transaction) => void;
  /** A store pass changed a prompt key to `value` (`undefined`: left out): reports a string the bridge did not give it. */
  storeWrote: (nodeId: string, key: string, value: unknown) => void;
  /** `node` with each prompt edited since it was built set to its string (`settle`). */
  settleNode: (node: Node) => Node;
  /** Forgets the prompts of every node `keep` rejects. */
  prune: (keep: (nodeId: string) => boolean) => void;
  detach: () => void;
};

const stringOf = (prompt: Prompt): string =>
  prompt.lastDerived ?? prompt.builtFrom;

/**
 * Which string each Muse prompt has (Yjs editor model spec §5). The bridge
 * never parses a store string to compare it: each prompt keeps the string its
 * fragment was built from and the markdown its last change derived. A
 * derivation equal to what the fragment derived as built clears the last
 * derived string, so undoing to the start gives the original string back,
 * not the editor's rewrite of it. At most one updater per prompt waits in
 * React Flow's queue, and it writes the prompt's string as it is when it runs.
 */
export function createPromptStrings(deps: {
  setNodes: (updater: (nodes: Node[]) => Node[]) => void;
  onForeignWrite: (nodeId: string, key: string) => void;
}): PromptStrings {
  const byNode = new Map<string, Map<string, Prompt>>();
  const byFragment = new WeakMap<object, Prompt>();
  /**
   * Prompts this device knew that `restored` put back while the bridge reads
   * one transaction. Their fragments are new, so `changedParentTypes` misses
   * them; a remote transaction derives them (sync spec §9).
   */
  const restoredNow = new Set<Prompt>();
  let detached = false;

  const promptOf = (nodeId: string, key: string): Prompt | undefined =>
    byNode.get(nodeId)?.get(key);

  const register = (prompt: Prompt): void => {
    const keys = byNode.get(prompt.nodeId) ?? new Map<string, Prompt>();
    keys.set(prompt.key, prompt);
    byNode.set(prompt.nodeId, keys);
    byFragment.set(prompt.fragment, prompt);
  };

  const queueUpdater = (prompt: Prompt): void => {
    if (prompt.queued) {
      return;
    }
    prompt.queued = true;
    deps.setNodes((nodes) => {
      prompt.queued = false;
      if (detached) {
        return nodes;
      }
      const value = stringOf(prompt);
      let changed = false;
      const next = nodes.map((node) => {
        if (node.id !== prompt.nodeId || node.data?.[prompt.key] === value) {
          return node;
        }
        changed = true;
        return withField(node, DATA_KEY, {
          ...node.data,
          [prompt.key]: value,
        });
      });
      return changed ? next : nodes;
    });
  };

  const derive = (prompt: Prompt): void => {
    try {
      const built = prompt.built ?? builtPromptMarkdown(prompt.builtFrom);
      prompt.built = built;
      const derived = built.plain
        ? promptFragmentToPlainText(prompt.fragment)
        : promptFragmentToMarkdown(prompt.fragment);
      prompt.edited = true;
      prompt.lastDerived = derived === built.markdown ? null : derived;
    } catch (error) {
      console.error(
        `Canvas document: could not derive ${prompt.key} of ${prompt.nodeId}`,
        error
      );
      return;
    }
    queueUpdater(prompt);
  };

  /** The markdown a received fragment derives (never plain text), or undefined, logged, when it cannot be derived. */
  const deriveReceived = (
    nodeId: string,
    key: string,
    fragment: Y.XmlFragment
  ): string | undefined => {
    try {
      return promptFragmentToMarkdown(fragment);
    } catch (error) {
      console.error(
        `Canvas document: could not derive ${key} of ${nodeId}`,
        error
      );
      return;
    }
  };

  return {
    built: (nodeId, key, fragment, value) => {
      register({
        nodeId,
        key,
        fragment,
        builtFrom: typeof value === "string" ? value : "",
        built: null,
        lastDerived: null,
        edited: false,
        queued: false,
      });
    },
    restored: (nodeId, key, fragment, copyValue) => {
      const prompt = promptOf(nodeId, key);
      if (prompt === undefined) {
        // A card this device never held: its copy's string, or with none the
        // markdown its fragment derives, held as the string it was built
        // from (sync spec §9, "Prompts of a received node"). A fragment the
        // same update created is not in `changedParentTypes`, so this is
        // where it is derived.
        const value =
          typeof copyValue === "string"
            ? copyValue
            : deriveReceived(nodeId, key, fragment);
        register({
          nodeId,
          key,
          fragment,
          builtFrom: value ?? "",
          built: null,
          lastDerived: null,
          edited: false,
          queued: false,
        });
        return value ?? copyValue;
      }
      prompt.fragment = fragment;
      byFragment.set(fragment, prompt);
      restoredNow.add(prompt);
      return prompt.edited ? stringOf(prompt) : copyValue;
    },
    afterTransaction: (transaction) => {
      for (const type of transaction.changedParentTypes.keys()) {
        const prompt = byFragment.get(type);
        if (prompt !== undefined && Object.is(prompt.fragment, type)) {
          derive(prompt);
        }
      }
      // An element another device put back (re-added under its id, as two
      // updates): its fragments are that device's, not what this device's
      // copy last derived. This device's own undo keeps 3.2's rule: its
      // restored fragment holds the text its entry describes.
      if (!transaction.local) {
        for (const prompt of restoredNow) {
          derive(prompt);
        }
      }
      restoredNow.clear();
    },
    storeWrote: (nodeId, key, value) => {
      const prompt = promptOf(nodeId, key);
      // A key left out holds no string, as `built` and `restored` read one:
      // a node the bridge rebuilt with no string for a prompt (sync spec §9,
      // "A replaced element") reads as the "" its prompt was built from.
      const written = value === undefined ? "" : value;
      if (
        prompt !== undefined &&
        written !== prompt.builtFrom &&
        written !== prompt.lastDerived
      ) {
        deps.onForeignWrite(nodeId, key);
      }
    },
    settleNode: (node) => {
      const prompts = byNode.get(node.id);
      if (prompts === undefined) {
        return node;
      }
      let data = node.data;
      for (const prompt of prompts.values()) {
        const value = stringOf(prompt);
        if (prompt.edited && data[prompt.key] !== value) {
          data = { ...data, [prompt.key]: value };
        }
      }
      return data === node.data ? node : withField(node, DATA_KEY, data);
    },
    prune: (keep) => {
      for (const nodeId of [...byNode.keys()]) {
        if (!keep(nodeId)) {
          byNode.delete(nodeId);
        }
      }
    },
    detach: () => {
      detached = true;
    },
  };
}
