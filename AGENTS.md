# Install SplayFlo for a local user

When the user asks to install, set up or run this repository, start the included **Muse** app on their computer. Use the local mock configuration by default. A coding agent can do this without a provider account or access to a canvas.

## 1. Check the workspace

- Work in the checkout the user opened. Confirm it contains `bun.lock`, `apps/server` and `scripts/start-local.sh`. Use a POSIX shell and run `bun --version`. The tested version is 1.4.2.
- If Bun is missing or older, explain the prerequisite. Get the user's permission before installing or upgrading system software. Use the [official Bun installation instructions](https://bun.sh/docs/installation) if authorized. Use a user-level installation. On a system without a POSIX shell, agree on a supported environment first.
- Allow space for dependencies and keep more than 5 GiB free on the media disk. If the machine has limited space, report the issue. Never clear a cache in this project to free space.
- Use a fresh checkout for a new installation. Preserve existing settings, edits, databases and media. If this checkout already hosts data, confirm it is the intended installation and follow the [backup guide](docs/recovery.md) before an upgrade. Never copy account data between computers as part of setup.

## 2. Install and start

Run this from the repository root in a terminal that will stay open. Follow its output until Muse reports that it is listening. The initial install may need network access to the package registry.

```sh
sh scripts/start-local.sh
```

The launcher installs the locked dependencies with lifecycle scripts disabled, builds the editor and Page viewer, and starts the server in mock mode on this computer only. Leave it running. Do not configure services at login, publish anything, connect a real model or enable agent access to the app.

If another application uses port 3001, leave it running. On a new installation choose a free port, for example `sh scripts/start-local.sh 3101`. Reuse that port for every subsequent command, check and restart. For existing installations, identify the intended process and port before starting a second copy.

Keep the standard launch sample-only. A request to install Muse does not authorize adding a key, starting the `--kie` profile or submitting live work. If the owner asks how to enable live media, point them to [Start with Kie](docs/providers.md#start-with-kie). Never request a key in chat.

## 3. Verify and hand over

In a second terminal in the same checkout, run

```sh
sh scripts/start-local.sh --check
```

For a custom port, use `sh scripts/start-local.sh --check 3101`. Require a successful exit. This checks the Muse API and editor page at the selected address. It prints the setup file path if that file exists, or the sign-in address otherwise. It does not create an account. If the server exits or the check fails, follow [local setup](docs/local-setup.md), report the failed step and keep private values out of the report.

Tell the user which directory and port you used, that **No AI providers connected** is expected, how to open **Models & providers** from the notice or **Canvas settings** and choose **Use sample results** without starting a run, how to [sign out](docs/local-setup.md#sign-out-before-restarting), stop and restart Muse, and which of these applies.

- **New installation.** Give the user the path to `apps/server/sqlite.db.setup.txt` and ask them to open the full link privately within 30 minutes. Never read or paste the setup link, choose a password or claim their account. The file disappears after setup.
- **Existing account.** Give the user the local address printed by the check, normally `http://127.0.0.1:3001/flow`. Use exactly that hostname.
- **No persistent terminal.** Tell the user when the temporary process has stopped and give the exact launch command to run in their own terminal.

Point them to [the sailboat exercise](docs/first-canvas/README.md). Leave browser sign-in to the user. For code changes, see [Contributing](CONTRIBUTING.md).
