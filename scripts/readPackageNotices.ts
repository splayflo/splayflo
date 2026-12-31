import { readFileSync } from "node:fs";
import { join } from "node:path";
import { upstreamNotices } from "./upstreamNotices";

function nonblank(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasServerNotices(entry: Record<string, unknown>, location: string) {
  const { bundles, notices } = entry;
  if (!(Array.isArray(bundles) && bundles.length && bundles.every(nonblank))) {
    throw new Error(`${location} needs a list of bundles`);
  }
  if (
    !(
      Array.isArray(notices) &&
      notices.every(
        (item: unknown) =>
          record(item) && nonblank(item.file) && nonblank(item.text)
      )
    )
  ) {
    throw new Error(`${location} has a malformed notice list`);
  }
  return notices.length > 0;
}

/** Read the original inventory unchanged. Only reviewed lockfile entries get supplemental terms. */
export function readPackageNotices(root: string, app: string) {
  const report = `apps/${app}/dist/THIRD_PARTY_LICENSES.json`;
  const input = readFileSync(join(root, report), "utf8");
  let entries: unknown;
  try {
    entries = JSON.parse(input);
  } catch (cause) {
    throw new Error(`Invalid JSON in ${report}`, { cause });
  }
  // The viewer may contain only local modules.
  if (!Array.isArray(entries) || (app !== "page" && !entries.length)) {
    throw new Error(`Expected a package inventory in ${report}`);
  }
  const gaps: string[] = [];
  const supplements: {
    name: string;
    version: string;
    identifier: string;
    release: string;
    note?: string;
    notices: { source: string; text: string }[];
  }[] = [];
  let packages: unknown[] | undefined;
  for (const [index, item] of entries.entries()) {
    const location = `${report} entry ${index + 1}`;
    const entry: unknown = item;
    if (!(record(entry) && nonblank(entry.name) && nonblank(entry.version))) {
      throw new Error(`${location} needs a package name and version`);
    }
    const { identifier, text } = entry;
    if (identifier != null && typeof identifier !== "string") {
      throw new Error(`${location} has an invalid license identifier`);
    }
    if (app !== "server" && text != null && typeof text !== "string") {
      throw new Error(`${location} has invalid license text`);
    }
    const hasText =
      app === "server" ? hasServerNotices(entry, location) : nonblank(text);
    const { name, version } = entry;
    const reviewed = upstreamNotices.find(
      (item) => item.name === name && item.version === version
    );
    if (reviewed) {
      const id = `${name}@${version}`;
      if (
        reviewed.undeclared
          ? identifier != null
          : identifier !== reviewed.identifier
      ) {
        throw new Error(`${location} license declaration changed for ${id}`);
      }
      if (!packages) {
        const lock: unknown = Bun.JSONC.parse(
          readFileSync(join(root, "bun.lock"), "utf8")
        );
        if (!(record(lock) && record(lock.packages))) {
          throw new Error("Missing package table in bun.lock");
        }
        packages = Object.values(lock.packages);
      }
      const matches = packages.filter(
        (row): row is unknown[] => Array.isArray(row) && row[0] === id
      );
      if (
        !matches.length ||
        matches.some((row) => row[1] !== "" || row[3] !== reviewed.integrity)
      ) {
        throw new Error(
          `Review ${id} in bun.lock before using the upstream notices`
        );
      }
      const notices = reviewed.notices.map(({ file, sha256, source }) => {
        const data = readFileSync(join(root, file));
        if (Bun.SHA256.hash(data, "hex") !== sha256) {
          throw new Error(`Review changed license text in ${file}`);
        }
        return { source, text: data.toString("utf8") };
      });
      supplements.push({
        name,
        version,
        identifier: reviewed.identifier,
        release: reviewed.release,
        note: reviewed.note,
        notices,
      });
      continue;
    }
    const missing: string[] = [];
    if (!nonblank(identifier)) {
      missing.push("identifier");
    }
    if (!hasText) {
      missing.push("text");
    }
    if (missing.length) {
      gaps.push(
        `${app} ${entry.name}@${entry.version} (${missing.join(", ")})`
      );
    }
  }
  return { gaps, supplement: `${JSON.stringify(supplements, null, 2)}\n` };
}
