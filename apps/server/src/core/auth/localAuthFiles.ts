import { randomBytes, randomUUID } from "node:crypto";
import {
  closeSync,
  constants,
  existsSync,
  fstatSync,
  linkSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { logEvent } from "@/core/logEvent";

function publish(path: string, value: string, replace: boolean) {
  // A crash cannot leave a partial secret. A second boot can publish a
  // secret only if nobody has yet done so. Setup rotates under the store lock.
  const temp = `${path}.${randomUUID()}`;
  writeFileSync(temp, value, { mode: 0o600, flag: "wx" });
  try {
    if (replace) {
      renameSync(temp, path);
    } else {
      linkSync(temp, path);
    }
  } catch (error) {
    if (
      replace ||
      !(error instanceof Error && "code" in error && error.code === "EEXIST")
    ) {
      throw error;
    }
  } finally {
    rmSync(temp, { force: true });
  }
}

export function localAuthFiles(databasePath: string) {
  const secretPath = `${databasePath}.auth-secret`;
  const setupPath = `${databasePath}.setup.txt`;
  return {
    secret(): string {
      if (!existsSync(secretPath)) {
        publish(secretPath, randomBytes(32).toString("base64url"), false);
      }
      const file = openSync(
        secretPath,
        // biome-ignore lint/suspicious/noBitwiseOperators: Combine POSIX open flags.
        constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK
      );
      try {
        const stat = fstatSync(file);
        if (
          !stat.isFile() ||
          stat.size !== 43 ||
          // biome-ignore lint/suspicious/noBitwiseOperators: Check group and world permissions.
          (stat.mode & 0o077) !== 0 ||
          (process.getuid && stat.uid !== process.getuid())
        ) {
          throw new Error("Muse requires a private local auth secret file");
        }
        const secret = readFileSync(file, "utf8");
        if (!/^[\w-]{43}$/.test(secret)) {
          throw new Error("Invalid local auth secret file");
        }
        return secret;
      } finally {
        closeSync(file);
      }
    },
    writeSetup(url: string) {
      publish(setupPath, `${url}\n`, true);
      logEvent(
        "INFO",
        `Muse owner setup link (valid for 30 minutes): ${setupPath}`
      );
    },
    clearSetup() {
      try {
        rmSync(setupPath, { force: true });
      } catch {
        // The committed owner makes the link unusable even if cleanup failed.
        logEvent(
          "WARNING",
          `Remove the inactive Muse setup file at ${setupPath}`
        );
      }
    },
  };
}
