# Add a node to Muse

Turn an image into a row of color swatches and wire the hex codes into another node. **Palette Extractor** runs in the browser as soon as it has an image. You can try it without a model, API key or cloud account.

The [source](../../apps/muse/src/components/Flow/palette/) ships with the checkout. The default editor leaves the example unregistered. Inspect [the patch](register.patch) to see the five wiring changes and a test for agent discovery.

## Run it

Start at the root of a clean SplayFlo checkout with Git and Bun. Use a working branch and stop any previous copy of this local server first.

```sh
set -e
git switch -c example-palette
bun install --frozen-lockfile --ignore-scripts
git apply --check examples/palette/register.patch
git apply examples/palette/register.patch
bun --no-install apps/muse/scripts/buildAgentNodeCatalog.ts
bun --no-install run test ./apps/server/src/domains/muse/agentAccess/graph/paletteCatalog.test.ts
bun --no-install run build
LLM_PROVIDER=mock bun --no-install run start
```

Follow the link in the private setup file named by the server to create your local account. If you have already set one up, sign in. For [canvases already in this browser](../../docs/recovery.md#if-muse-asks-about-existing-canvases), choose **Not now** to skip moving them. Mock mode keeps other features such as automatic naming from contacting a model provider. The palette uses actual pixels in either mode.

1. Drop a colorful PNG or JPEG onto an empty canvas. Drag a wire from its image output to empty space and choose **Palette Extractor** under **Combine**.
2. Drag the palette output to empty space and choose **Viewer**. Compare its hex codes with the swatches. Try **Text Merge** for a live text input or **Text Editor** to import a copy.
3. Move **Swatch count** from five to three in one drag. Undo the edit, redo it and reload the canvas. The count and wires should survive. The browser computes the colors again.
4. Disconnect the picture. The live output should clear. Connect a different picture to see its colors. A flat image can have fewer colors than requested.

The node accepts one image, including a one-item selection from Reduce. If the source sends several, select one there. A fully transparent image has no visible colors.

The node reads local media through Muse. A synced image missing on this device still needs the installation’s media server. If the image fails to load, restore access and choose **Retry image**. The extractor never sends pixels to a model.

## Make it yours

Start with [the pixel algorithm](../../apps/muse/src/components/Flow/palette/extractPalette.ts). It groups nearby RGB values, weights them by opacity and prefers distinct colors. The card samples a preview up to 160 pixels on its longest side. A swatch can be the average of several pixels, and tiny details can get missed.

Try changing [the Markdown formatter](../../apps/muse/src/components/Flow/palette/paletteToMarkdown.ts) to output a line of CSS color values. Update its test, run `bun --no-install run test ./apps/muse/src/components/Flow/palette/paletteToMarkdown.test.ts`, rebuild and restart. For a separate tool, give it a unique kind and new handle IDs so old canvases keep their meaning.

| What you control | Where it lives |
| --- | --- |
| Custom UI and computation | Keep the pixel algorithm independent of React. [The card](../../apps/muse/src/components/Flow/palette/PaletteExtractorFlowNode.tsx) reads the connected image, displays swatches and publishes Markdown when the source or count changes. |
| Defaults and history | [The definition](../../apps/muse/src/components/Flow/palette/definition.ts) implements [FlowNodeDefinition](../../packages/flow/src/registry/types.ts). Start with `createState`, put `swatchCount` in `undoableDataKeys` and record user edits in canvas history. Keep recomputable output in `localDataKeys`. |
| Sockets and picker | Declare the output datatype in [constants.ts](../../apps/muse/src/components/Flow/constants.ts). In [flowRegistry.tsx](../../apps/muse/src/components/Flow/flowRegistry.tsx), register the definition in `createMuseFlowRegistry`, allow only images on the input and make it single. |
| Live output and import | [Source resolution](../../apps/muse/src/components/Flow/llm/museResolveSourcePayload.ts) supplies text to other tools. [Viewer](../../apps/muse/src/components/Flow/llm/museResolveViewerPayload.ts) reads the display value separately. [Text Editor](../../apps/muse/src/components/Flow/createMuseTextNodeDefinitions.ts) needs the output listed among its import sources. |

These are source APIs and can change between versions. If the patch check fails, inspect the current registry and apply the same changes by hand. Avoid applying the patch twice.

## Check discovery

Regenerate the catalog after changing defaults, inputs, outputs or settings. Restart the server to load it. In [the generated catalog](../../apps/server/src/domains/muse/agentAccess/graph/museCanvasCatalog.json), check the following before submitting a patch.

- `media-image-out` lists `paletteExtractor/palette-image-in` as a target. Audio and video outputs do not.
- `paletteExtractor` has one single input and an editable `swatchCount`. Its local output is absent from saved defaults.
- `palette-markdown-out` has datatype `markdown` and lists `viewer/viewer-data`, `merge/merge-in` and `textEditor/text-editor-import`.

The catalog describes connections for agents. The browser still computes this node’s result. The generator also writes [paste aliases](../../apps/server/src/domains/muse/agentAccess/graph/musePasteAliases.json). Review both files and include any changes alongside your source, wiring and tests.

## Prepare a local patch

Stop the server. From the repository root, review the changed paths. The registration example creates a **new** discovery test. Include it explicitly so someone applying your patch gets that test too.

```sh
git status --short
flow=apps/muse/src/components/Flow
graph=apps/server/src/domains/muse/agentAccess/graph
git add -- "$flow/constants.ts" "$flow/createMuseTextNodeDefinitions.ts" "$flow/flowRegistry.tsx" \
  "$flow/llm/museResolveSourcePayload.ts" "$flow/llm/museResolveViewerPayload.ts" \
  "$graph/paletteCatalog.test.ts" "$graph/museCanvasCatalog.json" "$graph/musePasteAliases.json"
git diff --cached --stat
```

If you changed the formatter, also stage `"$flow/palette/paletteToMarkdown.ts"` and `"$flow/palette/paletteToMarkdown.test.ts"` with `git add --`. Review the entire staged diff. Leave out settings, accounts, media and build output.

```sh
git diff --cached --check
git diff --cached
(set -C && git diff --cached --binary > ../my-palette.patch)
```

Choose a fresh output filename if that file already exists. In a separate clean checkout of the same revision, run `git apply --check /path/to/my-palette.patch` and then `git apply /path/to/my-palette.patch` using the patch’s actual path. Install dependencies, regenerate the catalog, run the focused tests and build as above. Skip the two `register.patch` commands there. Your patch already includes registration.
