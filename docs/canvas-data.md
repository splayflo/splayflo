# Follow a change through a canvas

A user changes the color count on a Palette Extractor card, closes Muse and reopens the canvas. The count should return. The card can calculate the colors again from the connected picture. Those two values take different paths through SplayFlo.

Some comments use section numbers such as `sync spec §7`. The numbers repeat across topics. Use the topic and the behavior below to find the implementation in this checkout. The links describe the current code, which can change between releases.

## Decide what a node saves

Start with the [Palette Extractor definition](../apps/muse/src/components/Flow/palette/definition.ts) and its [card](../apps/muse/src/components/Flow/palette/PaletteExtractorFlowNode.tsx). The [example guide](../examples/palette/README.md) shows how to register it in Muse.

| Value | What the developer does | What the user sees |
| --- | --- | --- |
| `swatchCount` | Put the key in `undoableDataKeys`. Use `history.record` with a scope that includes the key. | Undo restores the previous count. The count travels with the canvas. |
| `value` | Put this derived Markdown in `localDataKeys`. Recompute it when the count or source changes. | A connected Viewer can show the palette. Each device derives the result locally. |
| The picture | Read the incoming wire and resolve its media reference. | The picture may still be loading when the card appears. |

Undo and sync are separate decisions. By default a regular node data key [participates in sync](../packages/flow/src/canvasDoc/isSyncedDataKey.ts). Canvas undo uses [an explicit list](../packages/flow/src/canvasHistory/createUndoableKeysOf.ts). Check the [node contract](../packages/flow/src/registry/types.ts) before adding a field.

## Follow an edit in the browser

| Editor model reference | Where to read |
| --- | --- |
| §1 · Document | [Canvas layout](../packages/flow/src/canvasDoc/canvasDocLayout.ts) defines the node and edge maps, ordering and per-device fields. Selection stays on the device. |
| §2 · Changes | [CanvasDocProvider](../packages/flow/src/canvasDoc/CanvasDocProvider.tsx) attaches the document. The [bridge](../packages/flow/src/canvasDoc/createCanvasDocBridge.ts) updates React Flow and writes local edits. It normally waits for motion to settle before writing positions. Changing a parent is an exception. |
| §3 · Undo | [Canvas history](../packages/flow/src/canvasHistory/createYjsCanvasHistory.ts) groups writes by step. A step that no longer changes anything can be skipped in the same press. |
| §4 · Object history | [Object definitions](../packages/flow/src/canvasHistory/createObjectsOf.ts) give each prompt fragment its own view of canvas history. Use `objectHistories` for additional objects. |
| §5 · Prompt text | [Prompt binding](../packages/flow/src/nodes/llm/usePromptBinding/usePromptBinding.ts) connects an editable field to a Yjs fragment. A wired prompt displays its source read-only. |

For a bound prompt, edit the fragment. [The bridge derives a string](../packages/flow/src/canvasDoc/createPromptStrings.ts) for consumers. It normally uses Markdown and preserves plain text for prompts that needed the [plain-text fallback](../packages/uikit/src/components/MarkdownEditor/buildPromptDocument.ts). Updating that string alone cannot edit the fragment. The [shared extensions](../packages/uikit/src/components/MarkdownEditor/promptExtensions.ts) define how a reference survives conversion. The [editor](../packages/uikit/src/components/MarkdownEditor/markdownEditorExtensions.ts) adds the interactive chip. See the [reopening cases](../packages/uikit/src/components/MarkdownEditor/MarkdownEditor.promptReferences.test.tsx) for renamed and missing references.

## Follow a save to a second device

In Muse, local saving, document sync and media upload can finish at different times. If the wire returns without the picture, check the media path separately.

| Sync reference | Start here |
| --- | --- |
| §1 · Server identity | [World matching](../packages/flow/src/storage/synced/matchSyncWorld.ts) compares the server’s world with the one recorded on the device. |
| §2 · Documents | [Document IDs](../packages/sync/src/parseDocId.ts) distinguish the canvas list, a canvas and individual generation, text and chat histories. |
| §4 · Server exchange | The [sync routes](../apps/server/src/domains/muse/sync/createSyncRoutes.ts) handle the changes feed, binary exchange and version requests. [The shared core](../packages/sync/src/createSyncCore.ts) applies document changes. |
| §§6–7 · Browser storage | [Tab startup](../packages/flow/src/storage/synced/startSyncedTab.ts) opens the signed-in user’s IndexedDB database and starts the write queue. [Synced storage](../packages/flow/src/storage/synced/createSyncedFlowStorage.ts) handles loading and editing leases. |
| §§8–9 · Other devices | [The client](../packages/flow/src/storage/synced/createSyncClient.ts) catches up and [sends pending changes](../packages/flow/src/storage/synced/createSyncPush.ts). A read-only bridge applies incoming updates without writing back. |
| §10 · Running jobs | [Batch ownership](../packages/flow/src/nodes/llm/video/drivenBatchVerdict.ts) distinguishes a job still driven by this device from a takeover or replacement. |
| §11 · Cleanup | [Server cleanup](../apps/server/src/domains/muse/sync/runSyncCleanup.ts) handles old documents and versions. |
| §12 · Muse | [Muse storage](../apps/muse/src/flowStorage/createMuseStorage.ts) connects Flow to the session. [Sign-out](../apps/muse/src/signOut/signOutOfAccount.ts) checks pending work and can ask the user to stay signed in. |
| §14 · Package exports | [Flow’s entry point](../packages/flow/src/index.ts) lists the storage, field classification and canvas import APIs available to an application. |

**Media store §5.** [Local media](../packages/flow/src/storage/local/media/createLocalMedia.ts) keeps files in IndexedDB by content hash. With a remote configured, eligible files enter [the upload queue](../packages/flow/src/storage/local/media/sendQueuedUploads.ts). A device-only write skips the queue. A local miss can trigger a download through the [media routes](../apps/server/src/domains/muse/media/createMediaRoutes.ts).

## Follow a restore

A canvas version and a server backup serve different purposes. For an installation-wide rollback, use the [recovery guide](recovery.md).

| Versions reference | What happens |
| --- | --- |
| §§2–4 · Reconnect | [The device](../packages/flow/src/storage/synced/isOfflineChangedIn.ts) checks which documents changed offline. The [exchange core](../packages/sync/src/createSyncCore.ts) decides what to keep as a version. The [request types](../packages/sync/src/types.ts) describe the versions API. |
| §§5–6 · Stored state | [Restore writes](../packages/sync/src/writeRestore.ts) and [cleanup](../apps/server/src/domains/muse/sync/runSyncCleanup.ts) govern what gets restored and retained. |
| §§7–8 · User action | [The restore action](../apps/muse/src/canvasVersions/VersionsPanel/runRestore.ts) waits for local saves and sends outstanding changes before requesting a restore. Restoring canvas content resets undo. Restoring histories alone preserves it. A [deleted canvas](../packages/flow/src/storage/synced/restoreAsNewInTab.ts) comes back under a new ID. |

For a new field, change it, undo, redo and reopen the same canvas. Check a second device for shared values. For local output, confirm the receiving device can recompute it once the input arrives.
