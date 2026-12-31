// Feed the shipped page the same ordered messages as DroidDeck, without a game or network.
import assert from "node:assert/strict";

let receive, click;
Object.defineProperty(globalThis, "localStorage", {
  value: {
    getItem() {
      return null;
    },
    setItem() {},
  },
});
const nodes = Object.fromEntries(
  ["strip", "panel", "tabs", "warning", "chest"].map((id) => [id, { style: {}, innerHTML: "" }]),
);
globalThis.document = {
  getElementById: (id) => nodes[id],
  addEventListener: (_, handler) => {
    click = handler;
  },
};
globalThis.window = {
  droiddeck: {
    onMessage(handler) {
      receive = handler;
    },
    onStatus() {},
    gameFileUrl: () => new Promise(() => {}),
  },
};
globalThis.setInterval = () => {};
await import("./page/main.js");
const send = (t, fields, session = "s") => receive(JSON.stringify({ t, session, v: 1, ...fields }));
const tap = (dataset) => click({ target: { closest: () => ({ dataset }) } });
const panel = () => nodes.panel.innerHTML;
const run = {
  on: true,
  stage: 11,
  name: "WS_40K_IMPERIAL_BASTION",
  minute: 1,
  time: 68,
  level: 9,
  kills: 50,
  gold: 73,
};
const build = { weapons: [[1, 3]], passives: [[2, 1]] };
send("run", { on: false });
assert.doesNotMatch(panel() + nodes.tabs.innerHTML, /Last run/);
send("items", {
  list: [
    { id: 1, name: "Chainsword", levels: 8 },
    { id: 2, name: "Dice", levels: 2 },
    { id: 3, name: "Flamer", levels: 8 },
  ],
});
send("run", run);
send("build", build);

send("map", {
  stage: 11,
  total: 3,
  missing: [
    { kind: "Rescue", name: "Hanniver" },
    { kind: "Rescue", name: "Armand" },
    { kind: "Paint", name: "Leadbelcher" },
  ],
});
assert.match(panel(), /data-discoveries/);
assert.match(panel(), /Hanniver · Armand · Leadbelcher/);
nodes.panel.scrollHeight = 900;
tap({ tab: "Ahead", discoveries: "" });
assert.equal(nodes.panel.scrollTop, 900);
assert.equal(panel().match(/class="find"/g).length, 3);
assert.match(panel(), /Waiting for the stage schedule/);
tap({ tab: "Build" });
assert.equal(nodes.panel.scrollTop, 0);
send("chests", { stage: 11, minutes: [{ at: 3, evolves: true }] });
assert.match(nodes.chest.textContent, /in 1:52/);
send("beat", {});
assert.match(nodes.chest.textContent, /in 1:52/);
tap({ tab: "Ahead" });
send("run", { ...run, time: 69 });
assert.match(nodes.chest.textContent, /in 1:51/);
send("offer", {
  open: true,
  cards: [
    { kind: "gear", id: 1 },
    { kind: "gear", id: 2 },
    { kind: "gear", id: 3 },
    { kind: "item", name: "Coins" },
  ],
});
assert.equal(panel().match(/class="on"/g)?.length, 4);
assert.equal(panel().match(/class="gain"/g)?.length, 3);
assert.match(panel(), /3 → 4/);
assert.match(panel(), /New/);
tap({ tab: "Setup" });
tap({ hints: "" });
assert.doesNotMatch(nodes.tabs.innerHTML, /Ahead/);
tap({ tab: "Build" });
assert.doesNotMatch(panel(), /id="chest"|Still to find/);
tap({ tab: "Level up" });
assert.equal(panel().match(/class="gain"/g)?.length, 3);
tap({ tab: "Setup" });
tap({ hints: "" });
send("offer", { open: false });
tap({ tab: "Build" });
assert.doesNotMatch(panel(), /class="gain"/);
send("run", { ...run, on: false, time: 70 });
assert.match(panel(), /Last run/);
assert.match(panel(), /Imperial Bastion/);
assert.match(nodes.strip.innerHTML, /01:10/);
assert.match(panel(), /Chainsword/);
assert.doesNotMatch(panel(), /Next event|Still to find|Evolutions/);
tap({ tab: "Setup" });
tap({ tab: "Last run" });
assert.match(panel(), /Chainsword/);
send("run", { ...run, time: 0, minute: 0 });
assert.doesNotMatch(panel(), /Last run|Chainsword/);
send("build", build);
assert.match(panel(), /Chainsword/);
send("run", { on: false });
assert.match(panel(), /Last run/);
assert.match(panel(), /Imperial Bastion/);
send("run", { on: false }, "new");
assert.doesNotMatch(panel() + nodes.tabs.innerHTML, /Last run|Chainsword/);
console.log("Page countdown, level previews and last run OK");
