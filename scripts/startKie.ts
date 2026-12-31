// The ordinary launcher never forwards any provider settings. For --kie,
// pass one key only to the server and keep it out of command arguments.
const { PATH, HOME, TMPDIR, KIE_API_KEY } = process.env;
const key = KIE_API_KEY?.trim();
const port = Bun.argv[2];
if (!(key && port && PATH && HOME)) {
  throw new Error("Use sh scripts/start-local.sh --kie with KIE_API_KEY set.");
}
if (!process.execve) {
  throw new Error(
    "Kie startup needs Bun with process.execve on a POSIX system."
  );
}
process.execve(
  process.execPath,
  [
    process.execPath,
    "--no-env-file",
    "--no-install",
    "apps/server/src/muse.ts",
  ],
  {
    PATH,
    HOME,
    TMPDIR: TMPDIR || "/tmp",
    PORT: port,
    LLM_PROVIDER: "kie",
    KIE_API_KEY: key,
  }
);

export {};
