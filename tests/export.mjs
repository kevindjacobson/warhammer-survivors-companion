// Optional offline demo. There is deliberately no save or assets input here.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { progress, replay } from "./campaigns.mjs";
import { viewer } from "./viewer.mjs";

const destination = process.argv[2];
if (!destination || process.argv.length !== 3) throw Error("Usage: node tests/export.mjs output.html");
const root = fileURLToPath(new URL("../", import.meta.url));
const read = (name) => readFileSync(join(root, name), "utf8");
const sample = (name, id) => progress(JSON.parse(read("tests/profiles/" + name + ".json")), id);
const cases = {
  aos: [0, sample("aos-first-rescue", "aos"), sample("aos-discoveries", "aos")],
  "40k": [0, sample("fresh-aos", "40k"), 63],
};
const temp = mkdtempSync(join(tmpdir(), "warhammer-export-"));
const runs = [];
try {
  const binary = join(temp, "native");
  execFileSync("sh", [join(root, "tests/compile.sh"), binary]);
  for (const [id, masks] of Object.entries(cases)) {
    const titles = [
      "Fresh campaign",
      id === "aos" ? "First rescue" : "Early unlocks",
      "All discoveries",
    ];
    for (const seed of [40000, 40001, 8675309])
      for (const [i, mask] of masks.entries())
        runs.push({ ...replay(binary, id, seed, mask), title: titles[i] });
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}
const script = execFileSync(
  process.env.ESBUILD || "esbuild",
  ["page/main.js", "--bundle", "--minify", "--format=iife", "--target=es2021"],
  { cwd: root, encoding: "utf8" },
);
const bridge = `window.droiddeck = {
  onStatus() {},
  onMessage(fn) { window.feed = (message) => fn(JSON.stringify(message)); },
  gameFileUrl: () => parent.artUrl || new Promise(() => {}),
};`;
const doc = read("page/index.html")
  .replace(
    '<link rel="stylesheet" href="main.css">',
    () => "<style>" + read("page/main.css") + "</style>",
  )
  .replace('<script src="/droiddeck/bridge.js"></script>', () => "<script>" + bridge + "</script>")
  .replace(
    '<script type="module" src="main.js"></script>',
    () => '<script type="module">' + script + "</script>",
  );
writeFileSync(destination, viewer(runs, doc), { flag: "wx" });
console.log(runs.length, "offline replay scenarios");
