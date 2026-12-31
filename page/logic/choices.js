import { called, nameOf, secret } from "./gear.js";
import { candidates, met } from "./recipes.js";

const UPGRADE = 40;
const PARTNER = 60;
const READY = 100;

function preview(g, recipe, id) {
  const part = recipe.parts.find((p) => p.id === id);
  if (!part || met(part)) return;
  const others = recipe.parts.filter((p) => p !== part);
  const missing = others.filter((p) => p.level === undefined);
  const level = (part.level ?? 0) + 1;
  const name = secret(g, recipe.result) ? "" : nameOf(g, recipe.result);
  const target = name ? " for " + name : "";

  if (met({ ...part, level }) && others.every(met))
    return { leads: (name || "Evolution") + " ready", score: READY };
  if (missing.length)
    return {
      leads: "Needs " + missing.map((p) => called(g, p.id)).join(" and ") + target,
      score: part.level == null ? 0 : 10 + level,
    };
  if (part.level == null && others.length)
    return {
      leads: "Pairs with " + called(g, others[0].id) + target,
      score: PARTNER + Math.max(...others.map((p) => p.level)),
    };
  if (level < part.needs)
    return {
      leads: "Reach level " + part.needs + target,
      score: part.level == null ? 0 : UPGRADE + level,
    };
}

export function choices(g, cards, hints) {
  const recipes = hints
    ? candidates(g).filter((r) => r.state === "open").sort((a, b) => a.steps - b.steps)
    : [];
  const offers = cards.map((card) => {
    const gear = card.kind === "gear";
    const level = gear ? g.held.get(card.id) : undefined;
    const next = level == null ? undefined : { from: level, to: level + 1 };
    let best;
    if (gear) {
      for (const recipe of recipes) {
        const hint = preview(g, recipe, card.id);
        if (hint && (!best || hint.score > best.score)) best = hint;
      }
    }
    return { card, next, leads: best?.leads, score: best?.score ?? 0 };
  });
  const top = Math.max(0, ...offers.map((offer) => offer.score));
  const unique = top >= UPGRADE && offers.filter((offer) => offer.score === top).length === 1;
  return offers.map(({ score, ...offer }) => ({ ...offer, best: unique && score === top }));
}
