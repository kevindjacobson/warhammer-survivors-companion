import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { replay, progress } from "./campaigns.mjs";

const binary = process.argv[2];
const profile = (id) => JSON.parse(readFileSync(new URL("./profiles/" + id + ".json", import.meta.url)));
const mixed = profile("fresh-aos");
assert.equal(progress(profile("aos-first-rescue"), "aos"), 18);
assert.equal(progress(profile("aos-discoveries"), "aos"), 62);
assert.equal(progress(profile("aos-discoveries"), "40k"), 0);
assert.equal(progress(mixed, "aos"), 0);
assert.equal(progress(mixed, "40k"), 26);
assert.throws(() => progress({}, "aos"), /SilosSaveData/);
for (const campaign of ["aos", "40k"]) {
  const aos = campaign === "aos";
  const make = (seed, mask) => replay(binary, campaign, seed, mask).steps;
  const steps = make(40000);
  assert.deepEqual(steps, make(40000));
  assert.deepEqual(
    steps.filter((s) => s.input.startsWith("pick")).map((s) => s.input),
    ["pick 2", "pick 4", "pick 3"],
  );
  if (aos) {
    const discovered = make(40000, progress(profile("aos-first-rescue"), "aos"))[1].messages;
    assert.deepEqual(
      discovered.find((m) => m.t === "map").missing.map((x) => x.name),
      ["Armand", "Leadbelcher"],
    );
    assert.deepEqual(discovered.find((m) => m.t === "pool").collected, [5]);
    assert.equal(discovered.find((m) => m.t === "map").missing[0].surname, "Callis");
  }
  const offers = (steps) => steps.filter((s) => s.input.startsWith("offer"));
  assert.notDeepEqual(offers(steps), offers(make(40001)));
  for (const { input, messages } of offers(steps)) {
    assert.deepEqual(
      messages.find((m) => m.t === "offer").cards.map((c) => c.id),
      input.split(" ").slice(1).map(Number),
    );
  }
  const list = steps.flatMap((s) => s.messages);
  assert(list.filter((m) => m.t === "hello").every((m) => !m.off.length));
  assert.equal(
    list.find((m) => m.t === "run" && m.on).name,
    aos ? "The Great Parch" : "WS_40K_IMPERIAL_BASTION",
  );
  assert.equal(list.find((m) => m.t === "items").list[0].name, aos ? "Tempest Axes" : "Chainsword");
  assert.equal(list.find((m) => m.t === "map").missing.length, aos ? 3 : 4);
  assert.deepEqual(
    list
      .find((m) => m.t === "chests")
      .minutes.filter((m) => m.evolves)
      .slice(0, 2)
      .map((m) => m.at),
    [1, aos ? 7 : 10],
  );
  const all = make(40000, 63)[1].messages;
  assert.deepEqual(all.find((m) => m.t === "map").missing, []);
  assert.deepEqual(all.find((m) => m.t === "pool").collected, [5, 6]);
  assert.equal(steps.at(-2).messages.find((m) => m.t === "run").time, 83);
  assert.deepEqual(steps.at(-1).messages.find((m) => m.t === "build").weapons, [[1, 1]]);
}
console.log("Seeded AoS and 40K reader + bridge replays OK");
