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

/** The game's word for an event as ours. Unknown ones are left out, not guessed. */
export const eventWord = (event) =>
  WORDS.find(([pattern]) => pattern.test(event))?.[1];

/** The minutes from `from` to `to` of an endless run, whose plan starts again every `cycle` minutes. */
function again(minutes, cycle, from, to) {
  const list = [];
  for (let at = from; at <= to; at++)
    list.push(
      ...minutes.filter((m) => m.at === at % cycle).map((m) => ({ ...m, at })),
    );
  return list;
}

/** What is planned from this minute on; in an endless run for one round ahead. */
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

/** Undefined: nothing is known about this stage. */
export function ahead(run, chests) {
  const { time } = run;
  // The game's own minute is 0 for the first minute of every further round. The clock goes on.
  const minute =
    run.cycles && !run.minute && time != null ? Math.floor(time / 60) : run.minute;
  if (
    !chests?.minutes?.length ||
    minute == null ||
    run.stage !== chests.stage
  )
    return undefined;
  // Some modes run the clock differently. Then the minutes still hold, but a countdown would lie.
  const steady =
    time != null && Math.abs(Math.floor(time / 60) - minute) <= 1;
  // The reader samples the clock and the stage minute separately at a boundary.
  const current = steady ? Math.floor(time / 60) : minute;
  const coming = planned(run, chests.minutes, current)
    .map((m) => ({
      at: m.at,
      now: steady && m.at === current,
      evolves: m.evolves,
      maybe: (m.chance ?? 100) < 100 || undefined,
      events: [
        ...new Set(
          (m.events ?? []).map(eventWord).filter((w) => w !== undefined),
        ),
      ],
    }))
    .filter((m) => m.evolves !== undefined || m.events.length);
  // Give the scheduled spawn a short "now" window. The drop itself depends
  // on killing the boss, so waiting all minute obscures the next opportunity.
  const eligible = coming.filter((m) => m.evolves && (!steady || time - m.at * 60 < 5));
  const hit = eligible[0];
  if (!hit) return { coming };
  const inSeconds =
    steady && !hit.now ? Math.max(0, hit.at * 60 - time) : undefined;
  const sure = hit.maybe && eligible.find((m) => !m.maybe)?.at;
  return {
    next: { at: hit.at, now: hit.now, inSeconds, maybe: hit.maybe, sure },
    coming,
  };
}

export const clock = (seconds) =>
  `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
export const countdown = (seconds) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
// Use first spawn times only. Repeats and probabilities depend on the run.
export function timeline(run, chests) {
  if (
    !chests?.minutes?.length ||
    run.stage !== chests.stage ||
    run.minute == null
  )
    return;
  const now = run.time ?? run.minute * 60;
  const minute = run.cycles && !run.minute ? Math.floor(now / 60) : run.minute;
  const rows = new Map();
  function add(at, label) {
    if (!label || at < now) return;
    if (!rows.has(at)) rows.set(at, new Set());
    rows.get(at).add(label);
  }
  for (const m of planned(run, chests.minutes, minute)) {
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
function namedEvent(kind, id) {
  const label = eventWord(kind);
  if (!label || !id) return label;
  const key = Object.keys(enemyLabels).find((k) =>
    ("_" + id + "_").includes("_" + k + "_"),
  );
  return key ? enemyLabels[key] + " " + label.toLowerCase() : label;
}
