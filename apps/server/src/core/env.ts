import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

function parseDotenv(contents: string): Record<string, string> {
  const out: Record<string, string> = {};

  for (const rawLine of contents.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }

    const eq = line.indexOf("=");
    if (eq === -1) {
      continue;
    }

    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (key) {
      out[key] = value;
    }
  }

  return out;
}

/**
 * Search up to and including the workspace root. An installation nested in
 * another project must never discover that project's data paths or secrets.
 * Only sets variables that are currently undefined.
 */
export function loadEnvFromParents(maxLevels = 4): void {
  let dir = process.cwd();

  for (let i = 0; i <= maxLevels; i++) {
    const envPath = resolve(dir, ".env");
    if (existsSync(envPath)) {
      const parsed = parseDotenv(readFileSync(envPath, "utf8"));
      for (const [key, value] of Object.entries(parsed)) {
        if (process.env[key] === undefined) {
          process.env[key] = value;
        }
      }
      return;
    }

    const parent = dirname(dir);
    if (parent === dir || existsSync(resolve(dir, "bun.lock"))) {
      return;
    }
    dir = parent;
  }
}

// Automatically load environment variables on import
loadEnvFromParents();
