# SplayFlo

<picture>
  <source media="(max-width: 700px)" srcset="docs/images/workspace-tall.webp">
  <img src="docs/images/workspace.webp" alt="Muse canvas with character sheets, a gemstone palette wired to an image prompt, a camera move over a skater, a relit loft, five views of a brushed titanium ship with a knitted fox in the cockpit, video clips and an audio waveform.">
</picture>

**SplayFlo** is an open-source toolkit for building node-based apps. **Muse** is its local studio for images, video, audio and 3D.

[Run Muse](#run-muse-locally) · [User guide](https://splayflo.ai/docs/muse/) · [Build a node](#build-your-own-nodes)

Edit your own files **without a cloud account or API key**. Connect an AI provider to generate new material.

Each card is a node. Wire **Cinematic Style** to **Generate Image** and the colors you pick from the gemstones become part of the prompt. **Camera Move** turns four keyframes into instructions for **Generate Video** to zoom in on the skater.

## From the canvas to the timeline

![Muse video timeline with five clips across two video tracks and a separate audio waveform. The preview shows Bear and Shark fishing together on a mountain lake.](docs/images/edit-video.webp)

At frame 49, **Bear** and **Shark** from *Lake crew* share a fishing boat. Later, the neon animation cuts in over the glass flower. A second wire sends that same clip to **Capture Frame** for a still.

This [Edit Video](docs/edit-video.md) timeline holds five imported clips on two video tracks, with a separate audio track underneath.

## Run Muse locally

**With a coding agent**, open a fresh checkout and say “Install this please.” The [agent instructions](AGENTS.md) cover setup and startup. You create the account.

**By hand**, use a fresh checkout without `.env` files, a POSIX shell and Bun 1.4.2 (the version tested here). Allow space for dependencies and keep more than 5 GiB free for media. Run this command from the repository root.

```sh
sh scripts/start-local.sh
```

1. **Create your local account.** Leave the terminal running. Open the full link in `apps/server/sqlite.db.setup.txt` privately within 30 minutes. Use that link even if your browser already shows **Sign in**. Choose a username and password and select **Create local account**.
2. **Make a cut.** Drop a video on the canvas. Drag a wire from its video output to empty space and choose **Combine → Edit Video**. Select **Open editor**, click the timeline inside the clip and press **S** to split. [Try the included images](docs/first-canvas/README.md) if you don’t have a clip handy.
3. **Come back later.** [Sign out before stopping Muse](docs/local-setup.md#sign-out-before-restarting). Run the same command and return to `http://127.0.0.1:3001/flow`.

**AI generation is optional.** On first launch, **No AI providers connected** is expected. Choose **Models & providers → Use sample results** to try the controls without contacting a provider. For live generation, [one Kie.ai key](docs/providers.md#start-with-kie) covers images, video, sound and music. Text and Chat need another provider. Live requests send inputs to the provider and can cost money.

**Keep your work.** Muse stores your projects in this checkout, including media under `.cache`. Stop Muse and [back up the database, signing secret and media together](docs/recovery.md) before cleaning or upgrading.

## Build your own nodes

The Palette Extractor example shows how to turn image pixels into color swatches. You define the React card, the data each socket accepts and what the node produces. SplayFlo uses those types to suggest compatible connections as you drag a wire. The shared packages also handle undo, storage and sync.

[Add a node to Muse](examples/palette/README.md) · [Explore the platform](docs/platform.md) · [Choose what to save and sync](docs/canvas-data.md)

## More guides

[Local setup](docs/local-setup.md) · [Agent connections](docs/agent-connections.md) · [Self-hosting](docs/self-hosting.md) · [Contributing](CONTRIBUTING.md) · [Private security reports](SECURITY.md)

SplayFlo code owned by Alex Golovanov is available under the [MIT License](LICENSE). Third-party materials retain their own terms. See [source credits](NOTICE) and [distribution notices](THIRD_PARTY_NOTICES.md).
