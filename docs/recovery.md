# Back up, upgrade and recover Muse

Back up SQLite, media and the signing secret **together while Muse is stopped**. Keep the matching release and settings. After an interrupted upgrade, use the previous release **and** its pre-upgrade backup. Startup can change SQLite before Muse reports a configuration error or starts listening.

This procedure covers a claimed, single-process [HTTPS installation](self-hosting.md) or [local quick start](../README.md) with the default storage layout. Use a private local disk with SQLite locking and hard links. Allow room for staging and independent copies of hard-linked results, plus more than 5 GiB free on the media disk.

## Record the baseline

1. Keep the exact current checkout with its locked dependencies, built editor and Web Page viewer, Bun version and service settings. Recovery requires `apps/server/src/cli/restoreMuse.ts` from that release. If upgrading, prepare the new release in a **separate clean checkout** using the [build steps](self-hosting.md#prepare-the-checkout-and-storage) before downtime, without server secrets.
2. Pause edits, agents and new runs. Bring devices online and wait for sync, uploads, results, delivery and cancellations to finish. Resolve pending work and uncertain submissions before continuing. If [sign-out stops](#if-sign-out-stops), preserve the device copy and resolve the warning first. Server backups exclude unsynced edits, local drafts and device-only renders.
3. In a fresh browser profile, sign in at the original origin. In the Network panel, read the **responses** to `/api/me` and `/api/muse/sync/changes`. Record the owner's `id`, name and role, and the sync `world` and `storeId` privately. The opening event on `/api/muse/events` also carries both sync values. Avoid saving cookies, login requests or network traces.
4. Save the [canvas and media checks](#check-the-reopened-installation) below as a private baseline in a separate folder. Record the time. Close tabs and keep old devices and agents disconnected during verification.
5. Restrict access to the operator, disable automatic restarts and stop Muse with Ctrl+C or SIGTERM. Confirm the server process has exited cleanly and nothing else can write to storage. Use only one server or recovery command at a time. Never clear a store owner lock by hand. This procedure excludes live copies and crash snapshots.

## Choose the data paths

Run the following in a private POSIX shell as the service account, with tracing off. Use absolute paths without symlinks, nested mounts or overlapping directories. Check the actual volume and settings first. Stop if storage is missing, unfamiliar or different from these layouts.

For the HTTPS guide, use the whole private directory, including `auth-secret`, `sqlite.db`, any `-wal`, `-shm` or journal files and all of `media/`, including job results and `store/`.

```sh
layout=hosted
data="$HOME/muse-data"
```

For the local quick start, run this instead from the **original checkout**. Keep every `apps/server/sqlite.db*` file, including `sqlite.db.auth-secret`, and all of `apps/server/.cache/muse-media/`. Keep these absolute paths even when running code from a separate checkout.

```sh
layout=local
data="$(pwd -P)/apps/server"
```

Record the absolute data path, layout, origin, port and world with the backup. If `MUSE_WORLD` was unset locally, the world is `local-` followed by the **first eight characters of the original store ID**. Save the actual world from the response above and set it explicitly on every later start. Rotation changes the default.

## Make a stopped backup

Define this helper in the shell for both backup and recovery. It records relative paths, directories, file sizes and SHA-256 digests in a new private file. It rejects symbolic links and special files in the selected tree and checks stored media against their content hashes. It never opens SQLite.

```sh
umask 077
muse_inventory() {
  TREE="$1" REPORT="$2" LAYOUT="$layout" bun --no-install -e '
    import { lstatSync, readdirSync, writeFileSync } from "node:fs"
    import { join } from "node:path"
    const { TREE, REPORT, LAYOUT } = process.env
    const local = LAYOUT === "local"
    if (!local && LAYOUT !== "hosted") throw Error("Unknown layout")
    const media = local ? ".cache/muse-media" : "media"
    const secret = local ? "sqlite.db.auth-secret" : "auth-secret"
    const rows = []
    async function visit(name) {
      const path = join(TREE, name)
      const stat = lstatSync(path)
      if (stat.isDirectory()) {
        rows.push([name])
        for (const child of readdirSync(path).sort()) await visit(join(name, child))
        return
      }
      if (!stat.isFile()) throw Error("Unexpected entry")
      const hash = new Bun.CryptoHasher("sha256")
      for await (const chunk of Bun.file(path).stream()) hash.update(chunk)
      const digest = hash.digest("hex")
      if (name.startsWith(media + "/store/") && name.endsWith(".media") &&
          name !== media + "/store/" + digest.slice(0, 2) + "/" + digest + ".media")
        throw Error("Media checksum mismatch")
      rows.push([name, stat.size, digest])
    }
    if (!lstatSync(TREE).isDirectory()) throw Error("Invalid root")
    if (local) {
      if (!lstatSync(join(TREE, ".cache")).isDirectory()) throw Error("Invalid cache")
      for (const file of readdirSync(TREE).sort())
        if (file.startsWith("sqlite.db")) await visit(file)
      await visit(media)
    } else await visit("")
    for (const required of ["sqlite.db", secret])
      if (!rows.some(([name, size]) => name === required && size > 0))
        throw Error("Missing database or secret")
    if (!rows.some(([name, size]) => name === media + "/store" && size === undefined))
      throw Error("Missing media store")
    writeFileSync(REPORT, JSON.stringify(rows), { flag: "wx", mode: 0o600 })
  '
}
```

Choose a **new** backup name each time. Run the entire block. Keep the backup, inventories and baseline private and outside the checkout. Never start Muse on the backup.

```sh
backup="$HOME/muse-backup-01"
mkdir "$backup" &&
  muse_inventory "$data" "$backup/source.json" &&
  if [ "$layout" = local ]; then
    mkdir "$backup/data" &&
      mkdir "$backup/data/.cache" &&
      cp -R -P "$data"/sqlite.db* "$backup/data/" &&
      cp -R -P "$data/.cache/muse-media" "$backup/data/.cache/"
  else
    cp -R -P "$data" "$backup/data"
  fi &&
  muse_inventory "$backup/data" "$backup/copied.json" &&
  cmp "$backup/source.json" "$backup/copied.json" &&
  echo "Backup verified"
```

Require **Backup verified**. On any failure, keep the source stopped, inspect the cause and retry with a new destination. Keep a verified copy on separate private storage in case the serving disk fails. A match cannot detect work already missing from the source. Rehearse recovery on an isolated machine at the original absolute paths before relying on a backup.

## Upgrade while offline

Keep traffic closed and the old server stopped. From the **new** prepared checkout, use the [start instructions](#start-one-server) below with the **intact** data in its original location. Muse applies migrations on startup. An ordinary upgrade or restart with the same database keeps its store ID. Skip rotation in this case.

Perform the [reopening checks](#check-the-reopened-installation) before resuming normal work. Keep the previous release and backup. If startup is interrupted, migration fails or a check fails, [roll back](#roll-back-or-restore-into-empty-storage). Do not start the old code on a database the upgrade touched.

## Roll back or restore into empty storage

1. Keep all clients and automatic restarts blocked. Stop the Muse service and confirm exit. For rollback, choose the **previous release and its verified pre-upgrade backup**. For a lost disk, choose the release matching the last verified backup. Edits and access changes after the backup can be lost.
2. Keep the failed installation intact and separate. Use the same absolute storage paths on an empty replacement volume, or move the known failed data directory aside to a new private name while stopped. For local defaults, move the entire failed checkout aside and run code from a separate, matching checkout. Recreate only the parent directories leading to the original `apps/server` path. Never merge with existing files. Job records can contain **absolute media paths**. Starting on a different path can lose results or read from the failed installation.
3. As the service account, set `layout`, `data` and `backup` to the recorded values. Define [the inventory helper](#make-a-stopped-backup) again if needed, including `umask 077`. The original `data` path must now be absent. Use a new private staging directory. Both comparisons must pass **before** any database command or server start.

```sh
stage="$HOME/muse-stage-01"
mkdir "$stage" &&
  cp -R -P "$backup/data" "$stage/" &&
  muse_inventory "$stage/data" "$stage/staged.json" &&
  cmp "$backup/source.json" "$stage/staged.json" &&
  mkdir "$data" &&
  cp -R -P "$stage/data/." "$data/" &&
  muse_inventory "$data" "$stage/restored.json" &&
  cmp "$backup/source.json" "$stage/restored.json" &&
  echo "Restore verified"
```

4. Require **Restore verified**. From the matching release root, rotate the restored sync store ID once, while still stopped. This applies to every database replacement, including a rehearsal on a copy. Do not use the creation flag.

```sh
unset SPLAYFLO_NEW_DATABASE
DATABASE_PATH="$data/sqlite.db" bun --no-install apps/server/src/cli/restoreMuse.ts
```

5. Require exit status 0 and `Muse sync store ID rotated.` Exit 2 means invalid arguments. Exit 1 means refusal or failure. On error or interruption, keep everything offline. Check the release, stopped state, owner lock and backup. Preserve the failed copy and repeat from a fresh verified copy. Never edit the lock, force a downgrade or skip rotation. Rotation changes SQLite, so the file comparison belongs before it.
6. Start the matching release and verify it below. A fresh setup link or a request to create an account on a previously claimed installation means recovery failed. Stop and recheck storage. Creating an empty database or claiming the same username cannot restore ownership.

## Start one server

From the selected release root, use a clean shell without provider credentials, `.env` files or tracing. Set `layout` and `data` as recorded. Block outbound provider traffic. Replace the example origin, port and world with the recorded values. For local defaults use `http://127.0.0.1:3001` with the original port and local world. Use production mode for this check so Muse refuses to create a missing database.

```sh
umask 077
unset SPLAYFLO_NEW_DATABASE
export NODE_ENV=production
export BETTER_AUTH_URL=https://studio.example.com
export MUSE_WORLD=studio
export PORT=3001
export DATABASE_PATH="$data/sqlite.db"
export LLM_PROVIDER=mock MUSE_NAME_TEXT_MODEL=off MUSE_NAME_IMAGE_MODEL=off
if [ "$layout" = local ]; then
  export MUSE_MEDIA_DIR="$data/.cache/muse-media"
  secret="$data/sqlite.db.auth-secret"
else
  export MUSE_MEDIA_DIR="$data/media"
  secret="$data/auth-secret"
fi
test -s "$DATABASE_PATH" && test -d "$MUSE_MEDIA_DIR/store" &&
  BETTER_AUTH_SECRET="$(cat "$secret")" && test -n "$BETTER_AUTH_SECRET" &&
  export BETTER_AUTH_SECRET &&
  bun --no-install run start
```

## Check the reopened installation

Record these results before the backup and compare after each upgrade, rollback or restore. Use a **fresh browser profile** each time so cached files cannot hide missing server data. Leave Run and Restore untouched.

- Without cookies, expect `/api/muse/health` to return 200 and `/api/me` and a private `/api/muse/media/<assetId>` to return 401. Use an asset ID from the canvas export below.
- Sign in at `/flow?mockLlm=1` with the original credentials. Compare `/api/me` with the saved owner ID, name and role. Confirm the same world. The store ID must stay the same on an intact upgrade and **change** on replacement. Open each original `/flow/<canvasId>` and verify the address stays on that canvas. Check titles, cards, settings, wires and the actual content of each selected result.
- Check card **History** and canvas **Versions** separately. In **Canvas settings**, compare Versions entries, dates, devices and sides, including History-only entries. Check the exact `versionId` values in the `/api/muse/sync/versions` response. Choose **Export canvas** for each important canvas and save to a new private folder.
- Check that `manifest.json` has an empty `missing` list. Compare `canvasId`, node and edge IDs, wire handles and all three history maps (`textEditorHistories`, `llmHistories`, `chatHistories`), including every version ID, number, value, lineage and `selectedVersionId`. Export timestamps and device viewports can differ. An export can omit unreadable histories and excludes server Versions. Keep the complete backup.
- After store rotation, a Replace card with one delivered batch can show `store_recovered` on the run and an increase of one in both `revision` and `finalized.revision` under `data.generation`. Require the same run ID, selected History version and media bytes. Confirm there was no new submission.
- Compare each exported media file with the baseline using `cmp` on the two paths. Require identical bytes and the same `media` entries by `assetId`, type and size. Check the private media request returns 200 for the owner. Review published page visibility and account access before reconnecting anyone. Restoring can reactivate old sessions and public links.

Keep traffic blocked on any unexplained difference, missing file or access failure. Startup runs cleanup, so older recovery points and unused media can expire. Rotation prevents the restored server from dispatching pending runs accepted under the previous store ID. Muse can still follow known provider jobs and deliver retained results even with mock selected. Resolve any uncertainty before enabling credentials or retrying work.

Once the checks pass, save the verified paths and settings for future starts. If using a service manager, stop the manual process before starting the managed one. Confirm the same results before reopening access.

After rotation, reconnect devices one at a time. Their copies can send changes **and deletions** back. Agent connections and grants belong to the old store ID. The owner should be able to open the restored canvases before reconnecting agents. Review and reauthorize only the agent access still needed.

## If Muse asks about existing canvases

A browser that stored canvases before sign-in can show a question before the editor opens. Choose **Not now** to leave those canvases in the browser and open your account. The question can return when you reload.

Move canvases only if they belong to you and the displayed account is the intended destination. To move them later, open a writable canvas and look for **Move this browser's canvases** in **Canvas settings**. If the account is wrong, choose **Sign out** before moving anything. On the main entry page, scroll below the card to find it beside your account. If you opened a saved canvas link, look in **Canvas settings** instead.

## If sign-out stops

Keep the tab open and the server running. Wait for the sign-in form before shutting down. Look for a message before you try again. Find **Sign out** in **Canvas settings** on the canvas or beside your account below the card on a waiting screen. A local save alone cannot confirm that another device can open the project.

| What Muse shows | How to keep your work |
| --- | --- |
| **Reconnect to sign out** | Reconnect to the same server. Open **Canvas settings** again and look for the **Sign out** button beside your account. |
| **Your last change is not saved yet** | Wait for the save to finish. If it keeps failing, check browser storage without clearing site data. **Leave anyway** skips the save check. |
| **Another tab is still busy** | Pause edits in all Muse tabs on this device. Let saves finish, then try **Sign out** again. |
| **Some changes are not on the server yet** or **Cannot check while offline** | Choose **Stay signed in**. Restore the connection and let uploads and sync finish. If Muse reports refused files, keep the originals and resolve the upload problem first. **Sign out anyway** can delete the only copy of unsynced work. |
| **Sign-out didn't work. Try again.** | Check that the server is running and reachable, then select **Retry**. If the message disappears, choose **Sign out** again. Both actions check for unsaved work. |

If Muse says the browser may finish signing out the next time it opens, keep the current tab open. Preserve any work that exists only on this device before reloading. If the warning persists, [ask for help](../CONTRIBUTING.md#issues-and-support) with the message you saw.
