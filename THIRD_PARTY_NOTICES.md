# Third-party notices

Review the exact files you plan to distribute. The build collects some notices automatically. It cannot establish ownership, grant permission or identify every dependency.

## Find the notices locally

The Muse editor, Page viewer and server build commands each copy the project’s [MIT License](LICENSE) to their own `dist/LICENSE`. They also copy the [source credits](NOTICE) to `dist/NOTICE`. Keep both files alongside the corresponding output. Third-party terms are separate.

After the frozen install, run `bun --no-install run build` from the repository root. Read the following files on disk. The standalone server does not expose a notices route.

- `apps/muse/dist/THIRD_PARTY_LICENSES.json` and `apps/page/dist/THIRD_PARTY_LICENSES.json` list packages Vite identifies in each JavaScript bundle. Entries may lack a license identifier or text. An empty list means Vite found no entries.
- Each app’s `dist/notices/Spectral/` contains the [ColorBrewer credit](licenses/ColorBrewer.txt), [Apache License 2.0](licenses/Apache-2.0.txt) and [Matplotlib terms](licenses/Matplotlib.txt). The palette is present even in Page builds with an empty package list.
- The editor also includes `dist/notices/DepthLight/Codrops.txt` for the original Depth Light reference and `dist/notices/ColorNames/CC0-1.0.txt` for the color data.
- `apps/muse/dist/notices/` includes copies from the installed packages for Yjs, @jsquash/webp and its codec, @tiptap/pm and its ProseMirror notices, and the Google Sans Code and Google Sans Flex font packages. For these packages, paths match those under `node_modules/`.
- `apps/muse/dist/fonts/` contains the separate Google Sans Flex font and its notice from `packages/uikit/public/fonts/`.

UIKit's `base.css` imports Tailwind CSS and `generated-colors.css`. UIKit's color plugin converts Radix color scales with Culori. These CSS inputs can be absent from Vite's JavaScript inventory, so the build also copies `@radix-ui/colors/LICENSE`, `culori/LICENSE` and `tailwindcss/LICENSE` into `apps/muse/dist/notices/`.

If collection fails, check the named file against the frozen installation and source tree. Resolve the discrepancy and repeat the build before using its output.

## Package notices by version

Keep `THIRD_PARTY_LICENSES.json` and `UPSTREAM_NOTICES.json` together in each distribution. The first file records what the bundler found. The second contains additional terms for the exact packages in that report. An empty array in the second file means the build found no matching supplemental records.

The [catalog](scripts/upstreamNotices.ts) pins each release, its npm integrity value, the source of each notice and the digest of the local copy. The [collector](scripts/readPackageNotices.ts) reads the [license files](licenses/) offline. It checks matching entries against `bun.lock` and the package declaration. An updated dependency requires a fresh comparison.

| Package versions | Source of the additional terms |
| --- | --- |
| `embla-carousel`, `embla-carousel-react`, `embla-carousel-reactive-utils` 8.6.0 | All three publish from the [same revision](https://github.com/davidjerleke/embla-carousel/blob/0fe65834136f1aa35e4c1a4a477e5ccb4bb5ee54/LICENSE). The shared MIT notice credits David Jerleke. |
| `@ai-sdk/provider-utils` 4.0.20, 4.0.46, 4.0.60 | The [4.0.20 release tag](https://api.github.com/repos/vercel/ai/git/tags/42229948615365c70fcde4cdc3e7eaf7f136a0fe) identifies the source used for its notice. Its npm record has no Git revision. All three revisions have the same [Vercel statement](licenses/ai-sdk.txt). Include both the statement and the [full Apache License 2.0](licenses/Apache-2.0.txt). |
| `drizzle-orm` 0.45.2 | The [repository license](https://github.com/drizzle-team/drizzle-orm/blob/273c78071d4841b497f5144734b38294df7ec64b/LICENSE) supplies the full Apache License 2.0 text used above. |
| `@better-auth/utils` 0.4.2 and 0.5.0 | Both [0.4.2](https://github.com/better-auth/utils/blob/b20329a32d78f1f9bcc088bbd6f982b28c4192f1/package.json) and [0.5.0](https://github.com/better-auth/utils/blob/f03c1c76aff7bfa3f4de4af47b112315c770a0d1/package.json) declare MIT and name Bereket Engida as author. The publisher added the [full notice](https://github.com/better-auth/utils/blob/ef522888b7b2ff77ca13f0afb476dfae8f297862/LICENSE) later. |
| `mcp-lite` 0.10.0 | The npm package omits the declaration and license file. The [npm release record](https://registry.npmjs.org/mcp-lite/0.10.0) points to the revision containing [Fiberplane’s MIT license](https://github.com/fiberplane/mcp-lite/blob/80cac3d5c696eb950247eb4ac4f9c2a04dfd2b72/LICENSE). The raw inventory preserves the missing declaration. |

## Server and media worker

Run `bun --no-install run --cwd apps/server build` separately from the repository root. Read both JSON files in `apps/server/dist/` alongside the bundles. The [server collector](apps/server/scripts/collectServerNotices.ts) uses Bun’s in-memory build metadata. It groups installed inputs that contributed bytes by package name and version, lists the bundles that use them and copies common license, copyright and notice files from each package root. Conflicting copies of one version fail the build.

In the original report, a null `identifier` means the collector found no declaration it could read. An empty `notices` array means it found no matching document. Check nested files, runtime dependencies outside the bundles and the copied mock fixtures separately.

## Check the built files

From the repository root, build both browser apps and the server in a fresh checkout. Then check their reports together.

```sh
bun --no-install run build &&
  bun --no-install run --cwd apps/server build &&
  bun --no-install scripts/checkBuiltApps.ts --require-notices
```

The [output check](scripts/checkBuiltApps.ts) matches the supplemental file to the raw inventory and the reviewed sources. It lists the app, package version and missing field for each remaining gap. The `--require-notices` option fails if any reported package lacks an identifier or notice text after this comparison. A pass cannot detect unlisted packages or establish permission to redistribute.

For local development, omit `--require-notices` to see the same list as warnings. Both modes reject malformed reports, mismatched records in the catalog and changes to the copies of the project license, source credits, supplemental notices and consent font license. Review the named file and entry, correct the source or collection step and rebuild.

## Artwork and credits

The [interface icons](packages/uikit/src/icons/index.ts), [playback controls](packages/uikit/src/components/ScreeningIcon/constants.ts), M-and-dot app icons and [first canvas illustration and sample layers](docs/first-canvas/README.md) are original SplayFlo artwork covered by the [project license](LICENSE).

Mediabunny 1.61.3 is in the editor, server and media worker. The npm package includes the [matching TypeScript source](https://github.com/Vanilagy/mediabunny/tree/9d36fc5779b254904bc609e66f2cd80ed8390b4b/src) in `src/`. A frozen installation places it in `node_modules/mediabunny/src/`. The [source credits](NOTICE) preserve the copyright header, which may be absent from minified output. The browser and server inventories include the MPL-2.0 text. When updating the dependency, compare the credits with the installed release and check the matching source location.

Package lists can miss data, artwork and adapted code. These credits follow the linked source files. Check the original terms and any changes before distribution.

| Material | Source and scope |
| --- | --- |
| [Color names](packages/uikit/src/utils/color/constants.ts) | Randall Munroe’s [2010 xkcd color survey](https://xkcd.com/color/rgb.txt) identifies the data as [CC0](licenses/CC0-1.0.txt). UIKit retains 836 of 949 entries and uses the spelling “gray.” |
| Spectral palette | The [depth renderer](packages/depth-scene/src/constants.ts) and [mock depth images](apps/server/src/core/llm/adapters/mock/renderMockDepthImage.ts) scale the 11 [ColorBrewer stops](https://github.com/axismaps/colorbrewer/blob/7d135fc4e19eda73f2eb1bf55fcdf4a04fe4881f/export/colorbrewer.json) from Matplotlib’s Spectral palette to sRGB bytes. The decoder finds the closest point between stops. The mock renderer interpolates colors. Keep the [palette credit](https://github.com/matplotlib/matplotlib/blob/d3ca9172e392048ec242b90e8423e88d1a3000b2/LICENSE/LICENSE_COLORBREWER) with the terms listed above. |
| [Depth Light smoothing](packages/uikit/src/components/NodeUI/presets/DepthLight/utils/smoothDepthBands.ts) | The helper computes neighborhood averages with cumulative sums. It replaces the former port. The design was inspired by Dominik Fojcik’s [Relighting Images demo](https://tympanus.net/codrops/2026/08/19/relighting-images-with-depth-maps-and-three-js/). See the [Codrops demo license](https://tympanus.net/codrops/licensing/) and the [included MIT notice](licenses/Codrops.txt). |
| [Yjs undo and redo patch](patches/yjs@13.6.33.patch) | The patch for Yjs 13.6.33 credits Shyu-x’s [pull request 810](https://github.com/yjs/yjs/pull/810). The patched `Item.js` and `UndoManager.js` match [revision ea4383f8](https://github.com/yjs/yjs/tree/ea4383f846f039b146160cbfbb1e992f5419249e/src). The patch includes rebuilt CommonJS and ES modules. |

The editor uses seven Google Sans Code subsets and nine Google Sans Flex subsets from Fontsource 5.3.1. The consent screen also uses a separate copy of the Flex Latin variable weight font. Keep the SIL Open Font License 1.1 notices with the fonts. The [consent font notice](packages/uikit/public/fonts/google-sans-flex-LICENSE.txt) is part of the source tree.

The [mock fixtures](apps/server/src/core/llm/adapters/mock/fixtures/) are sample data copied to `apps/server/dist/fixtures/`. The server also [constructs a texture from pixels](apps/server/src/core/llm/adapters/mock/writeMockMeshyGlb.ts). Keep the fixture files and generated samples in the artifact review even when the JavaScript inventory is complete.

## Before redistribution

Compare the distributed artifacts with `bun.lock`, the installed package manifests, license and notice files, and the sources of any copied assets. Review the server, workers, fonts, media, samples, generated files and patches separately. Preserve the applicable credits and terms with the distribution.
