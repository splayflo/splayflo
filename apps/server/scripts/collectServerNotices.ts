import { readdirSync, readFileSync } from "node:fs";
import { basename, join, relative, resolve, sep } from "node:path";
import { isRecord } from "@/types/typeguards";

type Bundle = Pick<Bun.BuildMetafile["outputs"][string], "inputs">;

function packageRoot(serverRoot: string, input: string) {
  const parts = relative(serverRoot, resolve(serverRoot, input)).split(sep);
  const index = parts.lastIndexOf("node_modules");
  if (index < 0) return;
  const count = parts[index + 1]?.startsWith("@") ? 2 : 1;
  return resolve(serverRoot, ...parts.slice(0, index + 1 + count));
}

function readPackage(folder: string) {
  const path = join(folder, "package.json");
  const manifest: unknown = JSON.parse(readFileSync(path, "utf8"));
  if (
    !isRecord(manifest) ||
    typeof manifest.name !== "string" ||
    !manifest.name.trim() ||
    typeof manifest.version !== "string" ||
    !manifest.version.trim()
  ) {
    throw new Error(`Missing package name or version in ${path}`);
  }
  const { name, version, license } = manifest;
  const identifier = isRecord(license) ? license.type : license;
  const files = readdirSync(folder, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isFile() &&
        /(?:^|[_-])(?:licen[sc]es?|notice|copying|copyright)(?:[\s.-]|$)/i.test(
          entry.name
        )
    )
    .map((entry) => entry.name)
    .sort();
  const notices = files.map((file) => {
    const text = readFileSync(join(folder, file), "utf8");
    if (!text.trim())
      throw new Error(`Empty notice in ${name}@${version}/${file}`);
    return { file, text };
  });
  return {
    name,
    version,
    identifier:
      typeof identifier === "string" && identifier.trim() ? identifier : null,
    notices,
  };
}

export function collectServerNotices(
  serverRoot: string,
  outputs: Record<string, Bundle>
) {
  const folders = new Map<string, Set<string>>();
  for (const [output, { inputs }] of Object.entries(outputs)) {
    for (const [input, { bytesInOutput }] of Object.entries(inputs)) {
      if (bytesInOutput === 0) continue;
      const folder = packageRoot(serverRoot, input);
      if (!folder) continue;
      const bundles = folders.get(folder) ?? new Set<string>();
      bundles.add(basename(output));
      folders.set(folder, bundles);
    }
  }

  const packages = new Map<
    string,
    { info: ReturnType<typeof readPackage>; bundles: Set<string> }
  >();
  for (const [folder, bundles] of folders) {
    const info = readPackage(folder);
    const key = `${info.name}@${info.version}`;
    const existing = packages.get(key);
    if (!existing) {
      packages.set(key, { info, bundles });
      continue;
    }
    if (JSON.stringify(info) !== JSON.stringify(existing.info)) {
      throw new Error(`Conflicting copies of ${key} in the server build`);
    }
    for (const bundle of bundles) existing.bundles.add(bundle);
  }
  return [...packages]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([, { info, bundles }]) => ({
      ...info,
      bundles: [...bundles].sort(),
    }));
}
