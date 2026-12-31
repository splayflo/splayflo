// Preloaded before every test file (see bunfig.toml).
//
// Bun's `mock.module` mutates the module registry and has no per-file
// teardown. When one process runs many test files, a mock installed by one
// file stays installed for every file that runs after it, so a test can read a
// stubbed module it never asked for and pass or fail for a reason that has
// nothing to do with the code it covers. Bun does not order test files by the
// order they are passed on the command line, so the damage is not even
// reproducible by re-ordering the arguments.
//
// `bun test --parallel` gives every test file its own global object and its
// own module registry (it implies `--isolate`), which removes the leak at the
// source. The root `bun run test` script passes this flag. The guard stops
// a bare `bun test` from running with a shared registry.
//
// Bun sets BUN_TEST_WORKER_ID only in `--parallel` worker processes, so its
// presence is the signal that this file's registry belongs to this file alone.
if (process.env.BUN_TEST_WORKER_ID === undefined) {
  throw new Error(
    "Run `bun run test` (which is `bun test --parallel`), not a bare `bun test`.\n" +
      "A bare `bun test` runs every file in one module registry, so a `mock.module` " +
      "call in one file leaks into every file that runs after it.\n" +
      "To run a subset: `bun run test <path-or-pattern>`."
  );
}
