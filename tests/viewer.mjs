// Fill the same timeline for a local test server or a self-contained HTML file.
import { readFileSync } from "node:fs";
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const code = (value) => JSON.stringify(value).replaceAll("<", "\\u003c");

export function viewer(runs, page = null) {
  const credits = [read("../LICENSE"), read("../NOTICES.md")]
    .join("\n")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;");
  const version = runs[0].steps[0].messages.find((m) => m.t === "hello").mod;
  return read("./replay.html")
    .replace("<!-- version -->", version)
    .replace("/*__DATA__*/[]", () => code(runs))
    .replace("/*__PAGE__*/null", () => code(page))
    .replace(
      "<!-- license -->",
      () => "<details><summary>Credits and license</summary><pre>" + credits + "</pre></details>",
    );
}
