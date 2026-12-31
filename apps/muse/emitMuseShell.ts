import { lstat, readdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { MUSE_OFFLINE_PROTOCOL } from "@/offline/createOfflineAdmission";
import {
  MUSE_SHELL_ENTRY_ATTRIBUTE,
  MUSE_SHELL_LIVE_REVISION,
  MUSE_SHELL_PROTOCOL_META,
  MUSE_WORKER_PATH,
  type MuseShellBuild,
  type MuseShellFile,
  type MuseShellLaunch,
  type MuseShellLaunchLink,
} from "@/offline/museShellProtocol";
import { MUSE_SHELL_DESCRIPTOR_ID } from "./museShellLauncher";
import { isVerifiedShellManifest } from "./shellLaunch";

const FILE_ORIGIN = "https://muse-shell.invalid";
const INDEX = "/index.html";
const BUILD_ID_PLACEHOLDER = "muse-shell-build-id-placeholder";
const BUILD_DATA_PLACEHOLDER = "muse-shell-worker-data-placeholder";
const LOCAL_URL = /^[A-Za-z0-9_./-]+$/;
const RESERVED_PATH = /^\/(api|openapi|p)(\/|$)/;

function createHtmlRewriter() {
  // biome-ignore lint/correctness/noUndeclaredVariables: HTMLRewriter is provided by Bun.
  return new HTMLRewriter();
}

function digest(bytes: string | ArrayBuffer): string {
  return new Bun.CryptoHasher("sha256").update(bytes).digest("hex");
}

function shellPath(source: string | null, from: string): string {
  if (!(source && LOCAL_URL.test(source)) || source.startsWith("//")) {
    throw new Error(`Muse shell URL must be local: ${source}`);
  }
  const file = new URL(source, new URL(from, FILE_ORIGIN));
  if (
    file.origin !== FILE_ORIGIN ||
    RESERVED_PATH.test(file.pathname) ||
    file.pathname === MUSE_WORKER_PATH
  ) {
    throw new Error(`Muse shell URL is outside the app shell: ${source}`);
  }
  return file.pathname;
}

async function compiledFiles(
  outDir: string,
  directory: string
): Promise<string[]> {
  const entries = await readdir(join(outDir, directory), {
    withFileTypes: true,
  });
  const files: string[] = [];
  for (const entry of entries) {
    const path = `${directory}/${entry.name}`;
    if (entry.isDirectory()) {
      files.push(...(await compiledFiles(outDir, path)));
    } else if (entry.isFile() && shellPath(path, INDEX) === path) {
      files.push(path);
    } else {
      throw new Error(`Unexpected compiled Muse asset: ${path}`);
    }
  }
  return files;
}

function readEmittedLinks(
  html: string,
  startupEntry?: string
): {
  launch: MuseShellLaunch;
  manifest: string;
} {
  const manifests: string[] = [];
  const entries: string[] = [];
  const styles: string[] = [];
  const preloads: string[] = [];
  const links: MuseShellLaunchLink[] = [];
  let title = "";
  createHtmlRewriter()
    .on("title", {
      text(chunk) {
        title += chunk.text;
      },
    })
    .on("link", {
      element(element) {
        const rel = element.getAttribute("rel");
        if (
          rel === "icon" ||
          rel === "apple-touch-icon" ||
          rel === "manifest"
        ) {
          const href = shellPath(element.getAttribute("href"), INDEX);
          const type = element.getAttribute("type") ?? undefined;
          const sizes = element.getAttribute("sizes") ?? undefined;
          links.push({ rel, href, type, sizes });
          if (rel === "manifest") {
            manifests.push(href);
          }
        }
        if (rel === "stylesheet") {
          styles.push(shellPath(element.getAttribute("href"), INDEX));
        }
        if (rel === "modulepreload") {
          preloads.push(shellPath(element.getAttribute("href"), INDEX));
        }
      },
    })
    .on('script[type="module"]', {
      element(element) {
        entries.push(shellPath(element.getAttribute("src"), INDEX));
      },
    })
    .transform(html);
  const [manifest] = manifests;
  const [htmlEntry] = entries;
  const entry =
    startupEntry === undefined ? htmlEntry : shellPath(startupEntry, INDEX);
  if (
    !(
      entry &&
      entries.length === 1 &&
      entry.startsWith("/assets/") &&
      entry.endsWith(".js")
    )
  ) {
    throw new Error("Expected exactly one compiled Muse app entry");
  }
  if (
    !(manifest && manifests.length === 1 && manifest.endsWith(".webmanifest"))
  ) {
    throw new Error("Expected exactly one emitted Muse web manifest");
  }
  return { launch: { entry, styles, preloads, title, links }, manifest };
}

async function manifestIcons(
  outDir: string,
  manifest: string
): Promise<string[]> {
  const value: unknown = await Bun.file(join(outDir, manifest)).json();
  if (
    typeof value !== "object" ||
    value === null ||
    !("icons" in value) ||
    !Array.isArray(value.icons)
  ) {
    throw new Error("Muse manifest has no icon list");
  }
  return value.icons.map((icon: unknown) => {
    if (
      typeof icon !== "object" ||
      icon === null ||
      !("src" in icon) ||
      typeof icon.src !== "string"
    ) {
      throw new Error("Muse manifest has an invalid icon URL");
    }
    return shellPath(icon.src, manifest);
  });
}

async function bundle(
  entry: string,
  define: Record<string, string>,
  format: "esm" | "iife" = "iife"
): Promise<string> {
  const result = await Bun.build({
    entrypoints: [join(import.meta.dir, entry)],
    tsconfig: join(import.meta.dir, "tsconfig.json"),
    target: "browser",
    format,
    define,
  });
  const [output] = result.outputs;
  if (!(result.success && output && result.outputs.length === 1)) {
    throw new Error(`Could not bundle Muse shell entry: ${entry}`);
  }
  return output.text();
}

function inlineScript(source: string): string {
  return `<script>${source.replaceAll("</script", "<\\/script")}</script>`;
}

export async function emitMuseShell(
  outDir: string,
  mode: "active" | "retire" = "active",
  startupEntry?: string
): Promise<MuseShellBuild | null> {
  const indexFile = join(outDir, INDEX);
  const html = await Bun.file(indexFile).text();
  const { launch, manifest } = readEmittedLinks(html, startupEntry);
  const { entry } = launch;
  const paths = await compiledFiles(outDir, "/assets");
  if (!paths.includes(entry)) {
    throw new Error(`Missing compiled Muse app entry: ${entry}`);
  }
  const icons = await manifestIcons(outDir, manifest);
  if (icons.length !== new Set(icons).size) {
    throw new Error("Duplicate URL in Muse shell files");
  }
  const verifiedPaths = new Set([
    ...paths,
    ...icons,
    ...launch.links.map(({ href }) => href),
  ]);
  if (
    verifiedPaths.has(INDEX) ||
    [...launch.styles, ...launch.preloads].some(
      (path) => !verifiedPaths.has(path)
    )
  ) {
    throw new Error("Missing or invalid Muse launch asset");
  }
  const files: MuseShellFile[] = await Promise.all(
    [...verifiedPaths].sort().map(async (path) => {
      const filename = join(outDir, path);
      if (!(await lstat(filename)).isFile()) {
        throw new Error(`Muse shell asset is not a file: ${path}`);
      }
      return { path, digest: digest(await Bun.file(filename).arrayBuffer()) };
    })
  );
  const [bootstrap, standaloneRecovery] = await Promise.all([
    mode === "active"
      ? bundle("museShellLauncher.ts", {
          __MUSE_INLINE_SHELL_LAUNCHER__: "true",
        })
      : bundle("museShellRecovery.ts", {
          __MUSE_INLINE_SHELL_RECOVERY__: '"app"',
        }),
    bundle("museShellRecovery.ts", {
      __MUSE_INLINE_SHELL_RECOVERY__: '"retry-page"',
    }),
  ]);
  const retryPage = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Connect to open Muse</title></head><body>${inlineScript(standaloneRecovery)}</body></html>`;
  const payload = JSON.stringify(BUILD_DATA_PLACEHOLDER);
  const workerTemplate = await bundle("offlineWorker.ts", {
    __MUSE_SHELL_BUILD__: mode === "active" ? payload : "null",
    __MUSE_SHELL_RECOVERY_PAGE__: JSON.stringify(retryPage),
  });

  let executable = entry;
  if (mode === "retire") {
    const retirement = await bundle(
      "retireOffline.ts",
      {
        __MUSE_RETIRED_APP_ENTRY__: JSON.stringify(entry),
      },
      "esm"
    );
    executable = `/assets/retire-offline-${digest(retirement)}.js`;
    await Bun.write(join(outDir, executable), retirement);
  }

  const protocolMeta = `<meta name="${MUSE_SHELL_PROTOCOL_META}" content="${MUSE_OFFLINE_PROTOCOL}">`;
  const launchDescriptor = JSON.stringify({
    buildId: BUILD_ID_PLACEHOLDER,
    liveRevision: MUSE_SHELL_LIVE_REVISION,
    launch,
  }).replaceAll("<", "\\u003c");
  const rewriting = createHtmlRewriter();
  if (mode === "active") {
    rewriting
      .on("head", {
        element(head) {
          head.append(
            `${protocolMeta}<script id="${MUSE_SHELL_DESCRIPTOR_ID}" type="application/json">${launchDescriptor}</script>${inlineScript(bootstrap)}\n`,
            { html: true }
          );
        },
      })
      .on(
        'link[rel="stylesheet"], link[rel="modulepreload"], link[rel="manifest"], link[rel="icon"], link[rel="apple-touch-icon"], script[type="module"], script[data-muse-theme], title',
        {
          element(element) {
            element.remove();
          },
        }
      );
  } else {
    rewriting
      .on('link[rel="modulepreload"]', {
        element(link) {
          link.remove();
        },
      })
      .on('script[type="module"]', {
        element(script) {
          script.before(`${protocolMeta}${inlineScript(bootstrap)}\n`, {
            html: true,
          });
          script.setAttribute(MUSE_SHELL_ENTRY_ATTRIBUTE, "");
          script.setAttribute("src", executable);
        },
      });
  }
  const bootstrapped = rewriting.transform(html);

  let build: MuseShellBuild | null = null;
  let index = bootstrapped;
  let worker = workerTemplate;
  if (mode === "active") {
    if (
      !(
        workerTemplate.includes(payload) &&
        bootstrapped.includes(BUILD_ID_PLACEHOLDER)
      )
    ) {
      throw new Error("Muse offline build placeholders are missing");
    }
    const liveRevision = MUSE_SHELL_LIVE_REVISION;
    const id = digest(
      JSON.stringify([
        bootstrapped,
        files,
        liveRevision,
        launch,
        workerTemplate,
      ])
    );
    index = bootstrapped.replace(BUILD_ID_PLACEHOLDER, id);
    const finalFiles = [...files, { path: INDEX, digest: digest(index) }].sort(
      (left, right) =>
        left.path < right.path ? -1 : Number(left.path > right.path)
    );
    build = { id, files: finalFiles, liveRevision, launch };
    if (!isVerifiedShellManifest(build)) {
      throw new Error("Invalid emitted Muse launch descriptor");
    }
    worker = workerTemplate.replace(payload, () => JSON.stringify(build));
  }
  await Bun.write(indexFile, index);
  await Bun.write(join(outDir, MUSE_WORKER_PATH), worker);
  return build;
}

if (import.meta.main) {
  const [, , outDir, mode, startupEntry] = process.argv;
  if (!(outDir && startupEntry && (mode === "active" || mode === "retire"))) {
    throw new Error(
      "Usage: bun emitMuseShell.ts <outDir> <active|retire> <startup-entry>"
    );
  }
  await emitMuseShell(resolve(outDir), mode, startupEntry);
}
