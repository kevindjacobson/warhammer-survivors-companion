const Busy = Error;
import { entries, headSize } from "./unity.js";

/** Cuts pieces out of a long file while it comes in, so that the rest never has to stay in memory. */
export async function pieces(url, wanted) {
  return cut(await open(url), new Uint8Array(0), wanted);
}

/** Reads the file's list of objects, then only those that `choose` picks. */
export async function objects(url, choose) {
  const reader = await open(url);
  let head = new Uint8Array(0);
  let need = 48;
  while (head.length < need) {
    const { done, value } = await reader.read();
    if (done) throw new Error("the file is cut short");
    const joined = new Uint8Array(head.length + value.length);
    joined.set(head);
    joined.set(value, head.length);
    head = joined;
    if (need === 48 && head.length >= 48) need = headSize(head);
  }
  const chosen = choose(entries(head));
  const found = await cut(reader, head, chosen);
  return chosen.map((entry, i) => ({ entry, bytes: found[i] }));
}

async function open(url) {
  const answer = await fetch(url).catch(() => undefined);
  if (!answer?.ok || !answer.body) throw new Busy(`cannot read ${url}`);
  return answer.body.getReader();
}

async function cut(reader, first, wanted) {
  if (wanted.reduce((sum, w) => sum + w.size, 0) > 64 << 20)
    throw new Error("too much to keep");
  const out = wanted.map((w) => new Uint8Array(w.size));
  const end = Math.max(0, ...wanted.map((w) => w.at + w.size));
  const order = wanted.map((w, i) => ({ ...w, i })).sort((a, b) => a.at - b.at);
  let at = 0;
  for (let chunk = first; ;) {
    while (order[0] && order[0].at + order[0].size <= at) order.shift();
    for (const w of order) {
      if (w.at >= at + chunk.length) break;
      const from = Math.max(at, w.at);
      const to = Math.min(at + chunk.length, w.at + w.size);
      if (to > from)
        out[w.i].set(chunk.subarray(from - at, to - at), from - w.at);
    }
    at += chunk.length;
    if (at >= end) break;
    const { done, value } = await reader.read();
    if (done) throw new Error("the file is cut short");
    chunk = value;
  }
  await reader.cancel().catch(() => {});
  return out;
}
