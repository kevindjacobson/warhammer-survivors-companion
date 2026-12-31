import { called } from "./gear.js";

/** The game's own rule (LevelUpFactory.HasEvolutionRequirements): what must be held, and what must be at its last level. */
export function partsOf(g, result) {
  const wanted = [
    ...(result.from ?? []),
    ...(result.req ?? []),
    ...(result.max ?? []),
  ];
  return [...new Set(wanted)].map((id) => {
    const item = g.items.get(id);
    const last = result.max?.includes(id) || item?.into === result.id;
    return {
      id,
      level: g.held.get(id),
      needs: last ? item?.levels : undefined,
    };
  });
}

const toGo = (p) =>
  (p.level === undefined ? 1 : 0) +
  Math.max(0, (p.needs ?? 0) - Math.max(1, p.level ?? 1));
export const met = (p) => p.level !== undefined && p.level >= (p.needs ?? 0);

/** Why a missing part will not come any more, or undefined. */
function outOfReach(g, p) {
  if (p.level !== undefined) return undefined;
  if (g.banished.has(p.id)) return "banished";
  const item = g.items.get(p.id);
  // Things lying in the stage go beyond the slots, and a result takes the place of the weapon it comes from.
  const slotless =
    item?.found || (item?.evolved && item.from?.some((id) => g.held.has(id)));
  // Two weapons that become one free a slot, but only afterwards.
  if (!slotless && (item?.passive ? g.free.passive : g.free.weapon) === 0)
    return "slot";
  // Results and things lying in the stage never come from a level-up, so their absence there says nothing.
  if (g.offered && !g.offered.has(p.id) && item && !item.evolved && !item.found)
    return "absent";
  return undefined;
}

/** Whether this result may be listed: the game's hidden ones and those with a rule of their own are left alone. */
const listed = (g, item) =>
  item.evolved && !item.special && (!item.hidden || g.collected?.has(item.id));

export function recipe(g, result) {
  const parts = partsOf(g, result);
  const steps = parts.reduce((sum, p) => sum + toGo(p), 0);
  const primed = g.primed ? g.primed.has(result.id) : true;
  let state = "open";
  if (g.banished.has(result.id) || parts.some((p) => outOfReach(g, p)))
    state = "blocked";
  else if (!steps) state = primed ? "ready" : "blocked";
  return { result: result.id, parts, state, steps };
}

const ORDER = { ready: 0, open: 1, blocked: 2 };

/** The evolutions this build is on the way to: a weapon for it is held, and the result is not. Closest first. */
export function recipes(g) {
  const list = [];
  for (const item of g.items.values()) {
    if (!listed(g, item) || g.held.has(item.id)) continue;
    const r = recipe(g, item);
    if (
      r.parts.some((p) => p.level !== undefined && !g.items.get(p.id)?.passive)
    )
      list.push(r);
  }
  return list.sort(
    (a, b) =>
      ORDER[a.state] - ORDER[b.state] ||
      a.steps - b.steps ||
      a.result - b.result,
  );
}

/** Two short lines for the card and the full explanation for a tap. */
export function recipeHint(g, r) {
  if (r.state === "ready") return { label: "Ready", detail: "Ready for a chest" };
  if (r.state === "blocked") {
    for (const p of r.parts) {
      const reason = outOfReach(g, p);
      if (!reason) continue;
      const item = called(g, p.id);
      if (reason === "slot")
        return { label: "No slot", item, detail: `No free slot for ${item}` };
      if (reason === "banished")
        return { label: "Banished", item, detail: `${item} is banished` };
      return { label: "Unavailable", item, detail: `${item} is not offered in this run` };
    }
    return { label: "Blocked", detail: "The game does not offer it in this run" };
  }
  const missing = r.parts
    .filter((p) => p.level === undefined)
    .map((p) => called(g, p.id));
  if (missing.length)
    return {
      label: missing.length === 1 ? "Needs" : `Needs ${missing.length} items`,
      item: missing.join(" + "),
      detail: `Needs ${missing.join(" and ")}`,
    };
  const low = r.parts
    .filter((p) => !met(p))
    .sort((a, b) => toGo(b) - toGo(a))[0];
  const n = toGo(low);
  const item = called(g, low.id);
  return {
    label: `Lv ${low.level} → ${low.needs}`,
    item,
    detail: `${item} · ${n} ${n === 1 ? "level" : "levels"} to go`,
  };
}
