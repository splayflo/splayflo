#!/bin/sh
# Run from the root of a disposable Git checkout after a frozen install.
set -eu
export LLM_PROVIDER=mock
unset INTEGRATION

if [ "$#" -gt 1 ]; then
  echo 'Usage: sh scripts/check-contribution.sh [expected-commit]' >&2
  exit 1
fi
revision=$(git rev-parse --verify HEAD)
if [ "$#" -eq 1 ] && [ "$1" != "$revision" ]; then
  echo "This checkout is not at the expected commit. Found $revision." >&2
  exit 1
fi
runtime=$(bun --version)
printf 'Checking %s on %s with Bun %s\n' "$revision" "$(uname -sm)" "$runtime"

graph=apps/server/src/domains/muse/agentAccess/graph
catalog=$graph/museCanvasCatalog.json
aliases=$graph/musePasteAliases.json
discovery=$graph/paletteCatalog.test.ts
wiring=packages/flow/examples/greenhouse.test.ts
formatter=apps/muse/src/components/Flow/palette/paletteToMarkdown.test.ts

git ls-files --error-unmatch -- LICENSE NOTICE bun.lock scripts/checkBuiltApps.ts scripts/readPackageNotices.ts \
  scripts/collectNotices.ts scripts/upstreamNotices.ts licenses/*.txt "$wiring" "$formatter" "$catalog" "$aliases" >/dev/null
changes=$(git status --porcelain --untracked-files=normal)
if [ -n "$changes" ]; then
  echo 'Use a clean checkout of the proposed commit.' >&2
  exit 1
fi

bun --no-install apps/muse/scripts/buildAgentNodeCatalog.ts
for file in "$catalog" "$aliases"; do
  blob=$(git rev-parse --verify "$revision:$file")
  actual=$(git hash-object --no-filters "$file")
  if [ "$blob" != "$actual" ]; then
    echo "$file differs from the committed bytes." >&2
    git diff "$revision" -- "$file"
    exit 1
  fi
  printf '%s matches Git blob %s\n' "$file" "$blob"
done

bun --no-install run test "./$wiring"
bun --no-install run test "./$formatter"
if [ -f "$discovery" ]; then
  git ls-files --error-unmatch -- "$discovery" >/dev/null
  bun --no-install run test "./$discovery"
else
  CATALOG=$catalog bun --no-install -e '
    const nodes = await Bun.file(process.env.CATALOG).json();
    if (nodes.some(node => node.kind === "paletteExtractor")) {
      throw new Error("Include paletteCatalog.test.ts with Palette Extractor registration.");
    }
  '
fi
bun --no-install run --cwd apps/server build
bun --no-install run build
bun --no-install scripts/checkBuiltApps.ts

changes=$(git status --porcelain --untracked-files=normal)
if [ -n "$changes" ]; then
  echo 'The check changed the checkout. Review these paths before submitting.' >&2
  printf '%s\n' "$changes" >&2
  exit 1
fi

final=$(git rev-parse --verify HEAD)
if [ "$revision" != "$final" ]; then
  echo 'HEAD changed during the check. Start again in a fresh checkout.' >&2
  exit 1
fi
printf 'Verified %s\n' "$revision"
