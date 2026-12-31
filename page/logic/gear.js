/** Everything the rules need, looked up by number. */

export function gear(items, build, pool = {}) {
  const left = (slots, used) =>
    slots === undefined ? undefined : Math.max(0, slots - used);
  return {
    items,
    held: new Map([...build.weapons, ...build.passives]),
    free: {
      weapon: left(build.weaponSlots, build.weapons.length),
      passive: left(build.passiveSlots, build.passives.length),
    },
    primed: pool.primed && new Set(pool.primed),
    banished: new Set(pool.banished),
    offered: pool.offered && new Set(pool.offered),
    collected: pool.collected && new Set(pool.collected),
  };
}

/** An evolution the player has never had: neither its name nor its picture is shown unasked. */
export const secret = (g, id) =>
  !!g.items.get(id)?.evolved && !g.held.has(id) && !seen(g, id);

export const nameOf = (g, id) => g.items.get(id)?.name ?? "something unknown";

/** The name, or words that give nothing away. */
export const called = (g, id) =>
  secret(g, id) ? "a new evolution" : nameOf(g, id);

/** A result the player has had before. Without the collection nothing counts as seen. */
export const seen = (g, id) => g.collected?.has(id) ?? false;
