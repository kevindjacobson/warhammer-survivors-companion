// Only these six yes/no flags leave the optional local SaveData reader.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

const fields = [
  "CollectedItems",
  "UnlockedCharacters",
  "UnlockedCharacters",
  "CollectedPaintPots",
  "CollectedWeapons",
  "CollectedWeapons",
];
const keys = {
  aos: [
    null,
    "WS_AOS_TOLL",
    "WS_AOS_CALLIS",
    "LEADBELCHER",
    "WS_AOS_WHIRLWIND_AXES",
    "WS_AOS_DUELLING_PISTOLS",
  ],
  "40k": [
    "WS_40K_RELIC_RELAY_IMPERIAL_BASTION_1",
    "WS_40K_KOZLOWSKI",
    "WS_40K_CATACHAN_LEGEND",
    "ABADDON_BLACK",
    "WS_40K_EVISCERATORCHAINSWORD",
    "WS_40K_HEAVY_BOLTER",
  ],
};

export function progress(data, campaign) {
  const silos = data?.SilosSaveData;
  if (!silos || typeof silos !== "object" || Array.isArray(silos))
    throw Error("Expected a Warhammer Survivors profile with SilosSaveData");
  const profile = silos["WH_" + campaign.toUpperCase()] ?? {};
  return keys[campaign].reduce((mask, id, i) => {
    const list = profile[fields[i]] ?? [];
    if (!Array.isArray(list)) throw Error("Unexpected collection in profile");
    return id && list.includes(id) ? mask | (1 << i) : mask;
  }, 0);
}

// The seed changes the positions of the four simulated cards. Choose by item,
// then record the slot and game time so every run has reproducible inputs.
export function replay(binary, campaign, seed, mask = 0) {
  let rng = seed;
  const commands = ["menu", "start", "time 45"];
  for (const [time, target] of [
    [45, 1],
    [53, 2],
    [67, 3],
  ]) {
    if (time === 67) commands.push("time 59", "time 60", "time 65");
    const ids = [1, 2, 3, 4];
    for (let i = 3; i > 0; i--) {
      rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
      const j = Math.floor((rng / 2 ** 32) * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    if (time !== 45) commands.push("time " + time);
    commands.push("offer " + ids.join(" "), "pause", "pick " + (ids.indexOf(target) + 1));
  }
  commands.push("time 83", "end", "start");
  const output = execFileSync(binary, [campaign, String(mask)], {
    encoding: "utf8",
    input: commands.join("\n") + "\n",
  });
  const steps = [];
  for (const line of output.trim().split("\n")) {
    if (line.startsWith("# ")) steps.push({ input: line.slice(2), messages: [] });
    else steps.at(-1).messages.push(JSON.parse(line));
  }
  assert.deepEqual(
    steps.map((s) => s.input),
    commands,
  );
  return { campaign, seed, steps };
}
