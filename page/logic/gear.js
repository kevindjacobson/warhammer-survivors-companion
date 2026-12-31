// WeaponData.name sometimes differs from the English in-game label.
const labels = new Map([
  ["W_FragGrenade", "Frag Grenade"],
  ["Boot", "Sabaton"],
  ["Bar Magnet", "Magnet"],
  ["Whirlwind Launcher", "Whirlwind Battery"],
  ["Anti-Wizard Flintlock", "Aqshian Firestakes"],
  ["Master Rune", "Kragg Blackhammer's Master Rune"],
  ["Lorai Fog", "Nebulous Sea-Fog"],
  ["Rope and Grapnel", "Rope & Grapnel"],
  ["Stormcharged Hammer", "Stormcharged Warhammer"],
  ["Malevolent_Maelstrom", "Malevolent Maelstrom"],
  ["ARCANA - GALAXY", "Warp Rifts"],
  ["Pask Squish", "Crush"],
  ["Vahl Squish", "Crush"],
  ["K9 Retaliation", "Retaliate"],
  ["Executioner Shotgun", "Executioner shotgun"],
  ["Gauntlets of Ultramar", "Gauntlets Of Ultramar"],
  ["Artefacts Of Power", "Artefacts of Power"],
  ["Blade Of the High Heavens", "Blade of the High Heavens"],
]);

export function itemIndex(list) {
  return new Map(list.map((item) => {
    const name = labels.get(item.name || item.art);
    return [item.id, name ? { ...item, name } : item];
  }));
}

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

export const secret = (g, id) =>
  g.items.get(id)?.evolved && !g.held.has(id) && !g.collected?.has(id);

export const nameOf = (g, id) => g.items.get(id)?.name || "Unknown item";

export const called = (g, id) => secret(g, id) ? "a new evolution" : nameOf(g, id);
