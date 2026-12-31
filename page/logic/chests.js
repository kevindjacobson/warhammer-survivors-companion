const WORDS = [
  [/GRETCHIN_SWARM/, "Gretchin swarm"],
  [/BOSS_SPAWN/, "Boss"],
  [/CARDINAL_SPAWN/, "Cardinal wave"],
  [/MONSTER_DANCE/, "Monster dance"],
  [/MEDUSA/, "Enemy wall"],
  [/CYCLE_COMPLETE/, "Cycle ends"],
  [/SWARM/, "Swarm"],
  [/WALL|CIRCLE|RING/, "Encirclement"],
];

const eventWord = (event) =>
  WORDS.find(([pattern]) => pattern.test(event))?.[1];

// After the first cycle, the stage clock repeats but the run clock continues.
function again(minutes, cycle, from, to) {
  const list = [];
  for (let at = from; at <= to; at++)
    list.push(
      ...minutes.filter((m) => m.at === at % cycle).map((m) => ({ ...m, at })),
    );
  return list;
}

function planned(run, minutes, minute) {
  const { cycle, cycles } = run;
  if (cycle && cycles) return again(minutes, cycle, minute, minute + cycle - 1);
  // The first round ends where the stage says so, which is not always after `cycle` minutes.
  const end =
    cycle && minutes.find((m) => m.events?.includes("CYCLE_COMPLETE"))?.at;
  if (!cycle || !end)
    return minutes.filter((m) => m.at >= minute).sort((a, b) => a.at - b.at);
  const first = minutes
    .filter((m) => m.at >= minute && m.at < end)
    .sort((a, b) => a.at - b.at);
  return [
    ...first,
    ...again(minutes, cycle, Math.max(minute, end), minute + cycle - 1),
  ];
}

export function stageSchedule(run, chests) {
  const { time, stage, minute } = run;
  if (!chests?.minutes?.length || minute == null || stage !== chests.stage) return;
  const clockMinute = Math.floor(time / 60);
  const steady = time != null &&
    (Math.abs(clockMinute - minute) <= 1 || (run.cycles > 0 && minute === 0));
  const current = steady ? clockMinute : minute;
  const rows = planned(run, chests.minutes, current);

  // Show the scheduled boss for five seconds. The chest drops on defeat.
  const eligible = rows.filter((row) => row.evolves && (!steady || time < row.at * 60 + 5));
  const hit = eligible[0];
  const next = hit && {
    at: hit.at,
    now: steady && current === hit.at,
    inSeconds: steady && current !== hit.at ? hit.at * 60 - time : undefined,
    maybe: hit.chance < 100,
    sure: hit.chance < 100 ? eligible.find((row) => !(row.chance < 100))?.at : undefined,
  };
  return { next, events: timeline(rows, steady ? time : current * 60) };
}

export const clock = (seconds) =>
  `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
export const countdown = (seconds) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
// Use first spawn times only. Repeats and probabilities depend on the run.
function timeline(minutes, now) {
  const rows = new Map();
  function add(at, label) {
    if (!label || at < now) return;
    if (!rows.has(at)) rows.set(at, new Set());
    rows.get(at).add(label);
  }
  for (const m of minutes) {
    if (m.bosses || m.evolves != null) {
      const chest =
        m.evolves == null
          ? ""
          : " · " +
            (m.chance < 100 ? "Possible " : "") +
            (m.evolves ? "Evolution chest" : "Chest");
      add(m.at * 60, (m.bosses > 1 ? m.bosses + " bosses" : "Boss") + chest);
    }
    m.events?.forEach((e, i) =>
      add(m.at * 60 + (m.delays?.[i] ?? 0), namedEvent(e, m.enemies?.[i])),
    );
  }
  return [...rows]
    .sort(([a], [b]) => a - b)
    .map(([at, names]) => ({ at, name: [...names].join(" · ") }));
}

const enemyLabels = {
  VERMINTIDE: "Rat",
  CLANRAT: "Clanrat",
  STORMVERMIN: "Stormvermin",
  RATOGOR: "Rat Ogor",
  BOINGROT: "Boingrot",
  BELLOFDOOM: "Bell of Doom",
  MOONCLANSTABBAS: "Moonclan Stabbas",
  LOONSMASHA: "Loonsmasha",
  MIGHTYSKULLCRUSHER: "Mighty Skullcrusher",
  BLOODCRUSHER: "Bloodcrusher",
  FLAMINGSKULL: "Flaming Skull",
  GREYSEER: "Grey Seer",
  WRATHAXE: "Wrath Axe",
  WARLOCKENGINEER: "Warlock Engineer",
  CLAWLORD: "Clawlord",
  BLOODSTOKER: "Bloodstoker",
  FLESHHOUND: "Flesh Hound",
  SKULLGRINDER: "Skullgrinder",
  ROCKGUTTROGGOTH: "Rockgut Troggoth",
  BLOODLETTER: "Bloodletter",
  SKULLCANNON: "Skull Cannon",
  FELLWATERTROGGOTH: "Fellwater Troggoth",
  TERMAGANT: "Termagant",
  HORMAGAUNT: "Hormagaunt",
  RIPPERSWARM: "Ripper",
  SPOREMINE: "Spore Mine",
  LEAPER: "Leaper",
  GRETCHIN: "Gretchin",
  BOY: "Boy",
  NOB: "Nob",
  WARRIOR: "Warrior",
  POXWALKER: "Poxwalker",
  NURGLING: "Nurgling",
  PLAGUEBEARER: "Plaguebearer",
  PLAGUEMARINE: "Plague Marine",
  WARBIKER: "Warbiker",
  BOMB_SQUIG: "Bomb Squig",
  PLAGUE_DRONE: "Plague Drone",
};
const enemyKeys = Object.keys(enemyLabels);

function namedEvent(kind, id) {
  const label = eventWord(kind);
  if (!label || !id) return label;
  const token = "_" + id + "_";
  const key = enemyKeys.find((part) => token.includes("_" + part + "_"));
  if (!key) return label;
  const event = label === "Enemy wall" ? "wall" : label.toLowerCase();
  return enemyLabels[key] + " " + event;
}
