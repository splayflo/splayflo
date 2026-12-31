# Run Muse on one computer

The [quick start](../README.md#run-muse-locally) uses a POSIX shell, Bun and a current browser. Bun 1.4.2 is the tested runtime. [Install Bun](https://bun.sh/docs/installation) if needed. You can run separate copies on two computers. Each one has its own account and canvases.

## Let an agent install it

Open the repository folder in a coding agent that reads [AGENTS.md](../AGENTS.md). You can ask

```text
Install this please.
```

If the agent does not discover the file automatically, point it to the installation instructions in the repository root. The agent may need permission to install Bun, download dependencies or run a local process. You choose the account name and password privately. Giving an agent access to the repository is separate from [sharing a Muse canvas](agent-connections.md).

## Start and return

Run `sh scripts/start-local.sh` from the repository root. Keep that terminal open. To check the API and editor page, run `sh scripts/start-local.sh --check` from the same directory in another terminal. Once Muse is ready, the check points you to the setup file if it exists. Otherwise it prints the sign-in address. Use Ctrl+C in the first terminal to stop Muse after your work has saved.

| What you see | What to do |
| --- | --- |
| The port is busy | Leave other applications running. For a new installation, use `sh scripts/start-local.sh 3101`, then `sh scripts/start-local.sh --check 3101`. Keep that port on restart. |
| A settings file was found | Use a separate clean checkout. Preserve the existing files. The quick start deliberately starts with local defaults. See [providers](providers.md) for a configured installation. |
| The install stops before building | Check Bun, disk space and registry access. Retry from the same directory. Keep `bun.lock` intact. |
| The browser asks you to sign in on first launch | Open the full link in `apps/server/sqlite.db.setup.txt` privately. The plain editor address is for returning users. |
| The setup link expired | Stop the unclaimed server with Ctrl+C, restart it and open the new link from the file. |
| The file is gone after setup | Open `http://127.0.0.1:3001/flow` with your chosen port. Sign in with the local account. Restarting cannot reset its password. There is no email reset. |
| HTTP 403 | Use the exact host and port from the link. Keep `127.0.0.1` instead of switching to `localhost`. |
| Muse asks about existing canvases | Choose **Not now** to continue without moving them. Read [the options](recovery.md#if-muse-asks-about-existing-canvases) first if you want to move work. |
| Sign-out pauses | Keep the tab and server open. [Follow the message](recovery.md#if-sign-out-stops) to protect unsaved changes. |

The username has 3–32 letters, digits, underscores or dashes, beginning with a letter or digit. The password has 12–128 characters. Use a private password manager. On shared computers clear **Remember this device**.

## Sign out before restarting

Wait for the canvas to finish syncing. Open **Canvas settings** with the sparkle in the lower-right corner. Scroll past **Mock LLM** to your account and choose **Sign out**. Wait for the sign-in form before stopping the server. If Muse warns about unsynced work, stay signed in and let it finish.

## Switch to a configured start

The quick start connects no AI provider. Local tools like Compose and Viewer work immediately. The model picker shows supported models, including ones you cannot run yet.

Open **Models & providers** from the notice at the top of the canvas. Check the starting models or choose **Use sample results**. You can also enable samples directly on an unavailable card when it offers that option. This turns on **Canvas settings → System Settings → Mock LLM** for this browser. It sends nothing by itself. Press **Run** or **Send** separately to try a sample. The banner stays visible after reload. Turning off samples leaves your work and History in place. Live generation needs a configured server.

If the model list could not load, select **Refresh models**. Refreshing does not run the card. Other tools can still work while one list is unavailable.

For live media with one key, [start with Kie](providers.md#start-with-kie). Open **Canvas settings → Models & providers** to check the list before submitting anything. The optional `--kie` flag passes only `KIE_API_KEY` to the server. Keep it out of project files and chat. Live requests share your inputs with the provider and may cost money.

For other [model defaults](providers.md#choose-defaults-for-new-cards) or [agent access](agent-connections.md), start the server directly. Sign out, wait for the sign-in form and stop the launcher first. Use `bun --no-install run start` in the same checkout with the same storage and port. If you started on port 3101, run `export PORT=3101` in that terminal first. Direct starts use the environment of that terminal. The quick launcher ignores custom defaults, agent options and storage paths.

## Keep the data together

Keep `apps/server/sqlite.db`, its adjacent files including `sqlite.db.auth-secret`, and the entire `apps/server/.cache/muse-media/` directory private and together. Clearing the media cache can permanently delete work. [Back up the stopped installation](recovery.md) before upgrading, moving or cleaning this checkout.

Use [self-hosting](self-hosting.md) for a shared HTTPS installation. The local launcher is for one computer and always starts in sample-only mode unless you explicitly choose `--kie`.
