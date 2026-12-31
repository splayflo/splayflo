import { statfsSync } from "node:fs";

const hostname = "127.0.0.1";
const rawPort = process.env.PORT ?? "";
const port = Number(rawPort);
const origin = `http://${hostname}:${port}`;

function stop(message: string): never {
  console.error(message);
  process.exit(1);
}

if (!/^[1-9]\d{0,4}$/.test(rawPort) || port > 65_535) {
  stop("Use a port number from 1 to 65535, such as 3101.");
}

if (Bun.argv[2] === "check") {
  try {
    const options = {
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    } satisfies RequestInit;
    const health = await fetch(`${origin}/api/muse/health`, options);
    const data: unknown = await health.json();
    if (
      !(health.ok && data) ||
      typeof data !== "object" ||
      !("domain" in data && data.domain === "muse") ||
      !("status" in data && data.status === "ok")
    ) {
      stop(`Muse did not report ready at ${origin}.`);
    }
    const page = await fetch(`${origin}/flow`, options);
    const build = Bun.file("apps/muse/dist/index.html");
    if (!(await build.exists()) || build.size === 0) {
      stop("This checkout has no editor build. Run the local launcher first.");
    }
    // The offline build fills in the title after launch. Compare its actual HTML.
    const matches =
      page.ok &&
      page.headers.get("content-type")?.startsWith("text/html") &&
      (await page.text()) === (await build.text());
    if (!matches) {
      stop(
        "The API is ready but the editor differs. Check the port and build."
      );
    }
    const setup = "apps/server/sqlite.db.setup.txt";
    if (await Bun.file(setup).exists()) {
      console.log(
        `Muse is ready on port ${port}. To create your account, privately open the full link in ${setup} within 30 minutes of startup.`
      );
    } else {
      console.log(`Muse is ready. Sign in at ${origin}/flow`);
    }
  } catch {
    stop(`Muse is not ready at ${origin}. Check the start log and port.`);
  }
} else {
  if (!Bun.semver.satisfies(Bun.version, ">=1.4.2")) {
    stop(`Found Bun ${Bun.version}. Use Bun 1.4.2 or newer.`);
  }
  const disk = statfsSync("apps/server");
  if (disk.bavail * disk.bsize <= 5 * 1024 ** 3) {
    stop("Muse needs more than 5 GiB free for media, plus space to install.");
  }
  // Check availability before changing dependencies or rebuilding an active site.
  try {
    const probe = Bun.serve({
      hostname,
      port,
      development: false,
      fetch: () => new Response(null, { status: 503 }),
    });
    await probe.stop(true);
  } catch {
    stop(
      `Cannot use ${origin}. Leave other apps running. For a fresh install, try another port, for example sh scripts/start-local.sh ${port === 3101 ? 3102 : 3101}.`
    );
  }
}
