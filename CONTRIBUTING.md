# Contributing to SplayFlo

## Issues and support

For suspected vulnerabilities or exposed data, follow the [private reporting instructions](SECURITY.md).

For setup help, start with the [local guide](README.md), [self-hosting](docs/self-hosting.md) or [recovery](docs/recovery.md). If this repository accepts issues, search first. For a new issue, include the Git revision, affected app or package, OS, Bun and browser versions, minimal steps, and the expected and actual results. Use mock mode and synthetic data. Leave out credentials, setup links, logs containing private information and real projects.

Support is best effort. Reproduce the issue in a separate installation. Once a public release is available, start with the current release line. There is no guaranteed response time, release schedule or backport to earlier lines.

## Prepare a change

Use the [platform guide](docs/platform.md) to find the shared package or app that owns the behavior. For comments such as `sync spec §7`, use the [canvas data guide](docs/canvas-data.md) to find the corresponding source. Work from a branch of this repository. Keep one change per patch or pull request. For a bug, add a focused regression test that fails before the fix and passes afterward. For new behavior, cover a working case and a failure case. Use the root `bun --no-install run test` command with the specific test file paths to preserve isolation.

[Palette Extractor](examples/palette/README.md) shows how to add a node, regenerate the agent catalog and paste aliases, and prepare a local patch. Registration is optional. These source APIs can change between versions. Preserve the meaning of existing node kinds, handles and saved settings. For incompatible changes, describe the migration and show that old canvases reopen with their data and wires intact.

## See a change in Muse

First [start Muse locally](README.md#run-muse-locally). After editing the client or a package it imports, [sign out](docs/recovery.md#if-sign-out-stops), stop the local server and rebuild from the repository root. Start the server again with the same port and data paths.

```sh
bun --no-install run build &&
  LLM_PROVIDER=mock bun --no-install run start
```

The start command reuses existing browser builds when both entry pages exist. Restarting alone can leave an earlier client on screen. For changes to the server source alone, restart the server.

Reopen Muse at the same address, sign in if needed and open the same canvas. A browser that has already run Muse can load its saved copy first. If **Muse update available** appears in the editor, choose **Update** to load the new build.

## Check a proposed revision

Use Git, Bun 1.4.2 and a POSIX shell. For local review or CI, start at the root of a **fresh, disposable Git checkout** of the proposed commit. For a patch, apply it to its stated base and commit the complete change locally first. Review untrusted code in an isolated environment with no secrets, write tokens, private services, existing data or `.env` files.

```sh
bun install --frozen-lockfile --ignore-scripts &&
  sh scripts/check-contribution.sh
```

To verify a particular proposal, pass its full commit ID as the only argument to `sh scripts/check-contribution.sh`. The check stops if this differs from the checkout. It compares HEAD again at the end and fails if the revision differs. The log names the revision, operating system, architecture and Bun version. Keep both catalog blob IDs and the final **Verified** line with the review. A local run covers only that checkout.

The check regenerates `museCanvasCatalog.json` and `musePasteAliases.json` in place. If the bytes of either file differ from the commit, even by a line ending, the check stops. Review the diff, run `bun --no-install apps/muse/scripts/buildAgentNodeCatalog.ts` on your branch and include the updated files.

The check runs the [greenhouse wiring example](docs/platform.md#try-another-domain) and palette formatter test. If your change registers Palette Extractor, it also requires and runs `paletteCatalog.test.ts`. It never applies the example patch. Run the tests specific to your change separately.

The command then builds the server and media worker, Muse editor and Page viewer. It [checks the outputs](scripts/checkBuiltApps.ts) for entry files, package inventories, copies of the license and source credits, and intact mock fixtures. It flags absolute paths to the checkout’s dependencies in server bundles. The checkout must still be clean when the command finishes. Inspect any reported changes before submitting.

The check reads `THIRD_PARTY_LICENSES.json` and `UPSTREAM_NOTICES.json` together. It lists each package version still missing a license identifier or notice text. Local development can continue with those warnings. A malformed inventory, conflicting package declaration or damaged notice copy fails the check. Before distribution, run the [stricter notice check](THIRD_PARTY_NOTICES.md#check-the-built-files) and resolve the remaining gaps.

## Submit for review

Use a pull request if available, or prepare a [local patch](examples/palette/README.md#prepare-a-local-patch). Include the base revision, what users will see, reproduction steps, compatibility impact, checks run and known gaps. Review the whole diff, including new files. Include only work you can redistribute and identify third-party sources and licenses. Exclude local settings, databases, media and build output.

Maintainers review behavior, compatibility and tests against this repository. They handle conflicts with other work and credit the author when merging or adapting an accepted change. Include the attribution you want published with a patch. Urgent fixes can ship independently of feature updates.
