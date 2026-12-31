# Building with SplayFlo

Start with the tool someone wants to use. For example, a colorist needs to see the dominant colors in a picture and pass those colors to another tool. The [Palette Extractor example](../examples/palette/README.md) implements that task in Muse. It also shows which decisions a different application would make for its own domain.

## Try another domain

A greenhouse probe reports temperature and relative humidity. A frost alarm needs one temperature reading. [Run the greenhouse example](../packages/flow/examples/greenhouse.test.ts) to see how an application expresses those rules using `@splayflo/flow`.

```text
Probe -- temperature --> Frost alarm
      -- humidity -----> no compatible input
```

From the repository root, after the [frozen install](../README.md#run-muse-locally), run this command. You can leave the server off.

```sh
bun --no-install run test ./packages/flow/examples/greenhouse.test.ts
```

The example checks three steps of wiring a canvas.

1. **Drag from an output.** The application gives each output a datatype and lists which types each input accepts. [The validator](../packages/flow/src/registry/createDatatypeConnectionValidator.ts) uses handle IDs, so keep those IDs unique within each role. Only the temperature output offers the alarm.
2. **Drag from the input.** [The picker's search](../packages/flow/src/utils/findCompatibleNodeTargets.ts) skips humidity, the probe's first output, and finds temperature. Either direction gives the same wire.
3. **Switch probes.** The application marks the temperature input as single. Once the connection is valid, [adding the new wire](../packages/flow/src/utils/appendFlowEdge.ts) replaces the old one at that input. The edge helper assumes the caller already checked compatibility.

The example uses empty card components to focus on the registry. A visible application supplies React cards, connects them to live values and passes the registry to the editor. See [Palette Extractor](../examples/palette/README.md) for a card that runs inside Muse.

## Follow one connection in Muse

```text
Media -- image --> Palette Extractor -- Markdown --> Viewer
                         ^
                         |
                   Swatch count
```

1. **Define the tool.** The [node definition](../apps/muse/src/components/Flow/palette/definition.ts) lists an input, an output and the initial settings. A stable node kind and handle IDs let saved canvases reopen. A handle identifies one connector on a node.
2. **Choose what connects.** The [Muse registry](../apps/muse/src/components/Flow/flowRegistry.tsx) assembles the node definitions and decides which pairs of handles can connect. [Flow](../packages/flow/src/registry/createNodeRegistry.ts) checks the definitions, including duplicate kinds and outputs with no declared datatype.
3. **Run the calculation.** The [card](../apps/muse/src/components/Flow/palette/PaletteExtractorFlowNode.tsx) reads the connected image, samples it in the browser and calls a [pixel function](../apps/muse/src/components/Flow/palette/extractPalette.ts) with no editor dependency. The count is undoable. The derived text is local and can be recomputed.
4. **Use the result.** Muse [resolves the output for connected tools](../apps/muse/src/components/Flow/llm/museResolveSourcePayload.ts) and [for display](../apps/muse/src/components/Flow/llm/museResolveViewerPayload.ts). Viewer follows the live result. Importing into Text Editor makes a copy.

The example is opt-in. Follow its registration steps before looking for the card in the picker. Registration currently happens in source. The workspace packages expose TypeScript and their interfaces can change between revisions.

## Where the application meets the platform

The [canvas route](../apps/muse/src/routes/flow.$canvasId.tsx) opens an existing project. It gives [FlowEditor](../packages/flow/src/editor/components/FlowEditor/FlowEditor.tsx) the registry, canvas ID, snapshot fingerprint, nodes, edges, viewport, catalog readiness and theme. The fingerprint identifies the snapshot loaded for editing.

An application chooses how to store the canvas. [Local storage](../packages/flow/src/storage/local/createLocalFlowStorage.ts) uses browser storage and Web Locks. [Transient storage](../packages/flow/src/storage/memory/createTransientFlowStorage.ts) holds a fixed scene in memory. [Muse storage](../apps/muse/src/flowStorage/createMuseStorage.ts) connects the editor to the signed-in user and sync service. The [Muse root](../apps/muse/src/components/MuseApp/MuseRoot.tsx) supplies queries and motion preferences. The [stylesheet](../apps/muse/src/styles/global.css) imports the shared styles and includes Flow components in Tailwind’s source list.

To decide which fields users can undo, which travel between devices and which a card recomputes, [follow a change through a canvas](canvas-data.md).

## Find the code

| Workspace | Responsibility |
| --- | --- |
| [Flow](../packages/flow/src/index.ts) | Node registry, canvas editor, connections, undo history and storage adapters |
| [UIKit](../packages/uikit/src/index.ts) | Shared controls, node cards and presentation |
| [Sync](../packages/sync/src/index.ts) | Document IDs, canvas changes and exchange between devices |
| [Wire](../packages/wire/src/shared.ts) | Message formats, limits and shared client and server types |
| [Models](../packages/models/src/index.ts) | Provider catalog, model capabilities and operation contracts |
| [Depth Scene](../packages/depth-scene/src/index.ts) | Depth decoding, scene rendering and camera interaction |
| [Muse](../apps/muse/src/main.tsx) | Creative tools, application routes and project workflows |
| [Server](../apps/server/src/muse.ts) | Standalone service for accounts, media, sync, generation jobs and agent access |
| [Page](../apps/page/src/main.ts) | Browser viewer for a scene shared by the Web Page node |

[Run Muse](../README.md#run-muse-locally) to try the application. For an edit, start with the [contribution guide](../CONTRIBUTING.md#see-a-change-in-muse).
