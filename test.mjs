import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { timeline, ahead } from "./page/logic/chests.js";
import { gear } from "./page/logic/gear.js";
import { recipe, recipeHint } from "./page/logic/recipes.js";
import { choices } from "./page/logic/choices.js";
import { readIcons } from "./page/art/icons.js";
import { createReadStream, readFileSync } from "node:fs";
import { Readable } from "node:stream";
const read = (scenario) => {
  const frames = {};
  for (const line of execFileSync(process.argv[2], [scenario], {
    encoding: "utf8",
  }).split("\n")) {
    const m = line.match(/^(\w+) 0 \S+ (.+)$/);
    if (m) frames[m[1]] = JSON.parse("{" + m[2] + "}");
  }
  return frames;
};
const a = read("four"),
  b = read("levelup");
assert.deepEqual(
  a.offer.cards.map((c) => c.id),
  [9, 7, 40, 41],
);
assert.deepEqual(
  b.offer.cards.map((c) => c.kind),
  ["gear", "limit", "item"],
);
const over = read("over");
assert.deepEqual(over.run, { ...a.run, on: false });
assert.equal(read("menu").offer.open, false);
assert.equal(read("odd").run.time, undefined);
assert.deepEqual(b.pool.primed, [100]);
assert.equal(a.items.list[0].texture, "40K_Items");
assert.deepEqual(b.map.missing, [{ kind: "Relic", id: 21 }]);
assert.equal(b.map.total, 4);
const g = gear(new Map(a.items.list.map((i) => [i.id, i])), a.build, a.pool);
assert.equal(choices(g, a.offer.cards, true).length, 4);
// The card should name the next requirement, even when several upgrades remain.
const result = { id: 3, from: [1], req: [2] };
const items = new Map([
  [1, { name: "Chainsword", levels: 8, into: 3 }],
  [2, { name: "Tape Measure", passive: true }],
  [4, { name: "Ring", passive: true }],
]);
function hint(level, passives = [], pool = {}, target = result) {
  const loadout = gear(items, { weapons: [[1, level]], passives }, pool);
  return recipeHint(loadout, recipe(loadout, target));
}
const tape = [[2, 1]];
assert.deepEqual(hint(1), {
  label: "Needs", item: "Tape Measure", detail: "Needs Tape Measure",
});
assert.deepEqual(hint(1, tape), {
  label: "Lv 1 → 8", item: "Chainsword", detail: "Chainsword · 7 levels to go",
});
assert.equal(hint(7, tape).detail, "Chainsword · 1 level to go");
assert.equal(hint(8, tape).label, "Ready");
assert.equal(hint(8, tape, { primed: [] }).label, "Blocked");
assert.equal(hint(1, [], { banished: [2] }).label, "Banished");
const many = hint(1, [], {}, { ...result, req: [2, 4] });
assert.equal(many.label, "Needs 2 items");
assert.equal(many.detail, "Needs Tape Measure and Ring");
console.log("Evolution hints OK");
const next = (time) => timeline({ stage: 11, minute: 3, time }, a.chests)[0];
assert.equal(next(181).at, 187);
assert.equal(next(188).at, 480);
assert.equal(next(187).name, "Termagant swarm");
assert.equal(timeline({ stage: 22, minute: 3 }, a.chests), undefined);
// An evolution chest is tied to the boss schedule and the in-game clock.
const schedule = { stage: 11, minutes: [
  { at: 2, evolves: false },
  { at: 3, evolves: true, chance: 30 },
  { at: 6, evolves: true, chance: 100 },
] };
const chest = (time, minute = Math.floor(time / 60)) =>
  ahead({ stage: 11, time, minute }, schedule)?.next;
assert.equal(chest(68).inSeconds, 112);
assert.equal(chest(179).inSeconds, 1);
assert.equal(chest(179).maybe, true);
assert.equal(chest(179).sure, 6);
assert.equal(chest(180).now, true);
assert.equal(chest(187).inSeconds, 173);
assert.equal(chest(188).at, 6);
assert.equal(chest(365), undefined);
assert.equal(chest(undefined, 1).inSeconds, undefined);
assert.equal(chest(20, 3).inSeconds, undefined);
assert.equal(ahead({ stage: 10, minute: 1, time: 68 }, schedule), undefined);
assert.equal(ahead({ stage: 11, minute: 0, time: 600, cycles: 1, cycle: 10 }, schedule).next.inSeconds, 180);

// A second run can start with the same weapon on the very same stage.
const replay = execFileSync(process.argv[3], ["replay"], { encoding: "utf8" })
  .trim().split("\n").map((line) => JSON.parse(line));
for (const topic of ["build", "chests", "map", "pool"])
  assert.equal(replay.filter((m) => m.t === topic).length, 2, topic);
assert.deepEqual(replay.filter((m) => m.t === "run").map((m) => m.on), [true, false, true]);

// Repeated failures in a core topic must stop the reader. Loss of
// optional data should leave the other topics available.
const manifest = JSON.parse(readFileSync(new URL("./companion.json", import.meta.url)));
for (const topic of ["ok", "run", "stage", "pool"]) {
  const messages = execFileSync(process.argv[3], [topic, "3"], { encoding: "utf8" })
    .trim().split("\n").map((line) => JSON.parse(line));
  const summary = messages.pop();
  const hello = messages.pop();
  assert.equal(hello.t, "hello");
  assert.equal(hello.mod, manifest.version);
  assert.equal(summary.beats, topic === "ok" || topic === "pool");
  if (topic === "pool" || topic === "run") {
    assert.deepEqual(hello.off, [topic + ": it kept failing"]);
  }
  if (topic === "pool") assert(messages.some((m) => m.t === "run" && m.time === 23));
}
console.log("Bridge version and failure handling OK");
if (process.argv[4]) {
  global.fetch = async (path) =>
    new Response(Readable.toWeb(createReadStream(path)));
  const icons = await readIcons(process.argv[4]);
  assert.equal(icons.get("40k_items/w_chainsword").w, 20);
  assert(icons.has("ws_items/w_nulnoil"));
  for (const frame of ["w_tempestaxes", "w_whirlwindaxes", "w_braceofpistols", "w_duelingpistols"])
    assert(icons.has("aos_items/" + frame), frame);
  console.log(icons.size + " game sprites");
}
console.log("Reader, choices, discoveries and timeline OK");
