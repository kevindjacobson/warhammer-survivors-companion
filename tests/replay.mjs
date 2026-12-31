// A private loopback fixture. Only an explicit set of UI files and the optional
// local icon source are served. SaveData is never a route or a browser input.
import { execFileSync, spawn } from "node:child_process";
import {
  openSync,
  closeSync,
  readSync,
  createReadStream,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import { headSize } from "../page/art/unity.js";
import { viewer } from "./viewer.mjs";
import { replay, progress } from "./campaigns.mjs";

const string = { type: "string" };
const { values: args } = parseArgs({
  options: {
    campaign: string,
    seed: string,
    save: string,
    assets: string,
    package: string,
    trace: string,
    serve: { type: "boolean" },
  },
});
const campaigns = args.campaign ? [args.campaign] : ["aos", "40k"];
const seed = Number(args.seed ?? 40000);
if (!campaigns.every((id) => ["aos", "40k"].includes(id)))
  throw Error("Use --campaign aos or --campaign 40k, or omit to run both.");
if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
  throw Error("Use an unsigned 32-bit integer for --seed.");
const root = fileURLToPath(new URL("../", import.meta.url));
const local = (name) => readFileSync(join(root, name), "utf8");
const tmp = mkdtempSync(join(tmpdir(), "warhammer-replay-"));
const binary = join(tmp, "campaigns");
const runs = [];
try {
  execFileSync("sh", [join(root, "tests/compile.sh"), binary], { stdio: "inherit" });
  const profile = args.save ? JSON.parse(readFileSync(args.save, "utf8").replace(/^\uFEFF/, "")) : null;
  for (const id of campaigns) {
    const test = replay(binary, id, seed, args.save ? progress(profile, id) : 0);
    runs.push(test);
    console.log(
      id,
      "seed",
      seed,
      test.steps
        .map((s) => s.input)
        .filter((s) => s.startsWith("pick"))
        .join(", "),
    );
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
if (args.trace)
  writeFileSync(args.trace, JSON.stringify(runs, null, 2) + "\n", { flag: "wx", mode: 0o600 });

const pages = [
  "index.html",
  "main.js",
  "main.css",
  "logic/chests.js",
  "logic/choices.js",
  "logic/gear.js",
  "logic/recipes.js",
  "art/icons.js",
  "art/ranges.js",
  "art/unity.js",
];
const files = new Map();
for (const path of pages) {
  const name = "page/" + path;
  const content = args.package
    ? execFileSync("python3", [
        "-c",
        "import sys,zipfile;sys.stdout.buffer.write(zipfile.ZipFile(sys.argv[1]).read(sys.argv[2]))",
        resolve(args.package),
        name,
      ])
    : local(name);
  files.set("/" + name, content);
}
// Reject accidentally swapped --save and --assets arguments before binding a port.
if (args.assets) {
  const header = Buffer.alloc(48);
  if (!statSync(args.assets).isFile()) throw Error("Expected a local resources.assets file");
  const fd = openSync(args.assets, "r");
  try {
    if (readSync(fd, header) !== header.length || headSize(header) < header.length)
      throw Error("Expected a Unity resources.assets file");
  } finally {
    closeSync(fd);
  }
}
files.set(
  "/droiddeck/bridge.js",
  `window.runs=${JSON.stringify(runs)};
window.withArt=${!!args.assets};\n` + local("tests/bridge.js"),
);
files.set("/browser.js", local("tests/browser.js"));
files.set(
  "/check",
  '<!doctype html><meta charset=utf-8><iframe width="538" height="403"></iframe><pre></pre><script src="/browser.js"></script>',
);
files.set(
  "/",
  viewer(
    runs.map((run) => ({
      ...run,
      title: args.save ? "From save copy" : "Fresh campaign",
    })),
  ),
);

let finish;
const results = new Promise((accept) => {
  finish = accept;
});
const server = createServer((req, res) => {
  const path = req.url.split("?")[0];
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' blob:; frame-ancestors 'self'",
  );
  if (req.headers.host !== "127.0.0.1:" + server.address().port) return res.writeHead(403).end();
  if (
    path === "/result" &&
    req.method === "POST" &&
    req.headers.origin === "http://" + req.headers.host
  ) {
    let body = "";
    req.on("data", (chunk) => {
      if (body.length < 16384) body += chunk;
    });
    req.on("end", () => {
      res.writeHead(204).end();
      try {
        finish(JSON.parse(body));
      } catch {
        finish({ error: "Invalid browser result" });
      }
    });
    return;
  }
  if (req.method !== "GET") return res.writeHead(405).end();
  if (path === "/icons" && args.assets) {
    const stream = createReadStream(args.assets);
    res.setHeader("Content-Type", "application/octet-stream");
    res.on("close", () => stream.destroy());
    stream.on("error", () => res.destroy());
    return stream.pipe(res);
  }
  if (!files.has(path)) return res.writeHead(404).end();
  const type = path.endsWith(".js")
    ? "text/javascript"
    : path.endsWith(".css")
      ? "text/css"
      : "text/html";
  res.writeHead(200, { "Content-Type": type + "; charset=utf-8" }).end(files.get(path));
});
await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
const base = "http://127.0.0.1:" + server.address().port;
if (args.serve) console.log("Step through the replay at", base, "and stop with Ctrl+C.");
else {
  const chrome =
    process.env.CHROME ||
    [
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/usr/bin/google-chrome",
      "/usr/bin/chromium",
      "/usr/bin/chromium-browser",
    ].find(existsSync);
  const profile = mkdtempSync(join(tmpdir(), "warhammer-browser-"));
  let child, timeout;
  try {
    if (!chrome) throw Error("Set CHROME to the path to Chrome or Chromium.");
    child = spawn(
      chrome,
      [
        "--headless",
        "--no-first-run",
        "--disable-background-networking",
        "--no-default-browser-check",
        "--window-size=740,615",
        "--hide-scrollbars",
        "--user-data-dir=" + profile,
        base + "/check",
      ],
      { stdio: "ignore" },
    );
    child.on("error", (err) => finish({ error: err.message }));
    child.on("exit", (code) => finish({ error: "Chrome exited early (" + code + ")" }));
    timeout = setTimeout(() => finish({ error: "Browser timed out" }), 25000);
    const result = await results;
    if (result.error) throw Error(result.error);
    if (result.tests?.length !== campaigns.length * 2) throw Error("Incomplete browser run");
    console.log(result.tests.join("\n"));
  } finally {
    clearTimeout(timeout);
    server.close();
    server.closeAllConnections();
    if (child?.pid && child.exitCode === null && child.signalCode === null) {
      const stopped = new Promise((done) => child.once("exit", done));
      child.kill();
      await stopped;
    }
    rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
  }
}
