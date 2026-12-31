# Host Muse on one server

Use a dedicated HTTPS origin and one Muse process. Caddy handles TLS on the same host and forwards all paths to Muse on loopback. The editor, sign-in, API, event stream and Web Page viewer share that origin. For a single computer, follow the [local quick start](../README.md).

## Prepare the checkout and storage

Use a non-root service account with a persistent home directory, Bun 1.4.2 and a POSIX shell. Start in a fresh checkout with no inherited application settings, credentials or `.env` files. Build before loading server secrets. Leave `PUBLIC_PAGE_ORIGIN` unset so Web Page links follow the browser origin.

```sh
bun install --frozen-lockfile --ignore-scripts
bun --no-install run build
```

Choose a **new**, private data directory outside the checkout. The example uses a local disk with SQLite locking and hard link support. Keep the whole media directory on one filesystem. Allow more than 5 GiB of free space in addition to your media.

Run once to create the directory and a random signing secret. If the directory exists, check its contents before continuing.

```sh
umask 077
mkdir "$HOME/muse-data" &&
  bun --no-install -e 'import { randomBytes } from "node:crypto"; console.log(randomBytes(32).toString("hex"))' > "$HOME/muse-data/auth-secret"
```

## Set the origin and server environment

Replace `studio.example.com` throughout with your dedicated host. Point its DNS to this server and have a working HTTPS site on your existing Caddy installation. Use this site block in your Caddyfile and apply it through your normal Caddy workflow.

```caddyfile
studio.example.com {
	reverse_proxy 127.0.0.1:3001
}
```

Keep the original Host and Origin headers. If HTTPS uses a nonstandard port, include it in the site address, public URL and checks. Allow long-lived event streams and media uploads up to 100 MiB. Keep port 3001 private. If you change it, update both the upstream and `PORT`.

For a private studio, limit access to the site through your VPN or a trusted network. If the site must be publicly reachable, use a per-client rate limit at your trusted proxy for `POST /api/auth/local`. Use the connection address or a client address verified by your proxy. Keep the application’s shared limit in place.

Set these values on **every start**, including in your service manager. Use the same account, absolute paths and secret each time. Choose a stable sync name for `MUSE_WORLD` using 1–64 lowercase letters, digits or dashes.

```sh
umask 077
export NODE_ENV=production
export BETTER_AUTH_URL=https://studio.example.com
export BETTER_AUTH_SECRET="$(cat "$HOME/muse-data/auth-secret")"
export MUSE_WORLD=studio
export PORT=3001
export DATABASE_PATH="$HOME/muse-data/sqlite.db"
export MUSE_MEDIA_DIR="$HOME/muse-data/media"
export LLM_PROVIDER=mock
export MUSE_NAME_TEXT_MODEL=off
export MUSE_NAME_IMAGE_MODEL=off
```

The public URL must be an origin with no path. Keep the signing secret stable and private. If you supply your own, use at least 32 random characters. Use the HTTPS URL in the browser even when the startup log shows the internal HTTP listener.

## Start and claim the installation

For a **brand-new database only**, run from the checkout root with the environment above.

```sh
SPLAYFLO_NEW_DATABASE=1 bun --no-install run start
```

Muse opens and migrates SQLite during startup. Never save the creation flag in a service definition. If an existing database goes missing, stop and check the volume and paths. Follow the [recovery steps](recovery.md#roll-back-or-restore-into-empty-storage) before restarting.

From another terminal, check the public address without cookies.

```sh
origin=https://studio.example.com
curl -i "$origin/api/muse/health"
curl -i "$origin/api/me"
curl -i "$origin/api/llm/models?outputModality=image"
```

Expect HTTP 200 with `{"status":"ok","domain":"muse"}` for health and HTTP 401 with `{"error":"Sign in required"}` for both private requests. Health alone does not check storage, sync or provider access. A 403 suggests a host or origin mismatch. Check the proxy and `BETTER_AUTH_URL` first.

Open the full HTTPS link from `$HOME/muse-data/sqlite.db.setup.txt` privately within 30 minutes. Select **Create local account** with a 3–32 character username and a 12–128 character password. Use letters A–Z or a–z, digits, underscores or dashes for the username, starting with a letter or digit. Save your credentials. The setup link works once. Restart an unclaimed server for a fresh link. If the account exists, sign in at `/flow`. There is no public registration or email password reset.

### If Muse says “Too many attempts”

The installation shares a limit of 10 sign-in or setup attempts in a rolling minute, including successful sign-ins. Existing sessions stay active. Pause automatic retries. Wait for the `Retry-After` delay in seconds on the HTTP 429 response, or wait a full minute after attempts stop, then try once. If the message returns, check the proxy’s traffic limits before retrying.

## Verify HTTPS before enabling strict transport

For the default ports, check the public hostname without cookies or a setup link. Replace the example hostname. [Caddy’s automatic HTTPS](https://caddyserver.com/docs/automatic-https) normally redirects HTTP to HTTPS.

```sh
curl -sS -D - -o /dev/null http://studio.example.com/flow
curl -sS -D - -o /dev/null https://studio.example.com/flow
```

Expect the HTTP response to redirect to the same path on HTTPS. The HTTPS request should succeed with a valid certificate and return HTTP 200. If you use a custom public HTTPS port, verify that the redirect includes it. Caddy’s internal `https_port` setting alone does not change the public URL. Resolve any certificate or redirect errors first. Always open the initial setup link directly on HTTPS.

Once certificate renewal works reliably, you can have browsers remember to use HTTPS for this host. Add this line inside the site block above, apply the change and repeat the HTTPS check.

```caddyfile
header Strict-Transport-Security "max-age=300"
```

Look for one `Strict-Transport-Security: max-age=300` header. Start with five minutes. Increase the lifetime only if you can keep HTTPS working. [HSTS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Strict-Transport-Security) takes effect after a browser receives the header over HTTPS. To retire it, serve `max-age=0` over working HTTPS and keep the certificate valid until the previous lifetime has elapsed for returning clients.

## Check the editor and persistence

If Muse [asks about canvases already in this browser](recovery.md#if-muse-asks-about-existing-canvases), choose **Not now** to keep them separate from this exercise.

1. Turn on **Canvas settings → System Settings → Mock LLM**. Drop a small PNG on the canvas. Drag its image output to empty space and choose **Generate → Replace**. Muse may insert a Coalesce node. Check that the **Model** button shows **Kie.ai · Nano Banana 2.1**, then select **Find objects**. Expect two sample regions.
2. Choose **Canvas settings → Sign out**. [Resolve any warnings](recovery.md#if-sign-out-stops) and wait for the sign-in form. Stop Muse with Ctrl+C or SIGTERM and wait for exit. For ordinary starts use the environment above and this command, without the creation flag.

   ```sh
   bun --no-install run start
   ```

3. Sign in at `/flow` in a fresh browser profile and enable **Mock LLM** there too. Check the picture, wires and regions. The canvas address should start with your HTTPS origin and `/flow/`. Web Page links use the same origin and `/p/`. Anyone with a published page link can view its content without signing in. Once you unpublish, Muse stops serving that page. Copies already downloaded or cached may remain accessible.
4. Open **Canvas settings → Models & providers**. Follow [the model setup guide](providers.md) to change defaults or add a live provider. Before adding live credentials, set a spending limit with the provider if available. Muse does not enforce a monetary cap. For a shared server keep using your existing server environment. The `--kie` launcher is for a single-computer installation.

Browser copies can contain unsynced work. If sign-out warns of pending changes, stay signed in and resolve the sync or storage problem first. An upload returning HTTP 507 can mean the media disk has less than 5 GiB free or its free space cannot be read.

Agent connections are optional. To let an agent view a single synced canvas, follow [the sharing guide](agent-connections.md). Review existing connections before enabling editing. Check active jobs before disconnecting an agent. Disconnection does not cancel jobs that Muse has already accepted.

## Backups and upgrades

[Back up the stopped installation](recovery.md) before upgrading. Keep SQLite and its side files, all media and the signing secret together with the original settings and matching release. If an upgrade fails, recover the previous release and its pre-upgrade data before reopening access.
