import { readIcons, iconFor } from "./art/icons.js";
import { gear, nameOf, secret } from "./logic/gear.js";
import { recipes, recipeHint } from "./logic/recipes.js";
import { choices } from "./logic/choices.js";
import { ahead, clock, countdown, timeline } from "./logic/chests.js";

const $ = (id) => document.getElementById(id);
const esc = (x) =>
  String(x ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const deck = window.droiddeck;
let status = "waiting",
  last = 0,
  state = {},
  current = "",
  selected = "Build",
  hints = true,
  auto = true,
  stale = false;
let items = new Map(),
  shown = new Set();
try {
  hints = localStorage.getItem("hints") !== "off";
} catch {}
const brand =
  '<div class="brand"><svg viewBox="0 0 90 46" fill="currentColor"><path d="M42 2h6v8h-6zM27 11h36v4H27zm14 6h8v19l-4 9-4-9zM0 5l25 6v6h12v5L7 13zm10 12 27 9v5l-21-8zm10 11 17 7v5l-12-6zM90 5l-25 6v6H53v5l30-9zM80 17l-27 9v5l21-8zM70 28l-17 7v5l12-6z"/></svg>Warhammer Survivors</div>';
const heading = (s) => "<h2>" + esc(s) + "</h2>";
// Keep the ticking text separate so the cards and scroll position survive each tick.
function scheduleHeading(title) {
  return "<h2>" + esc(title) + '<span id="chest"></span></h2>';
}
function chestText(next, full) {
  if (!next) return "";
  const name = (next.maybe ? "Possible " : "") +
    (full ? "evolution chest" : "chest");
  if (next.now) return name + " now";
  if (next.inSeconds == null) return name + " at " + clock(next.at * 60);
  return name + " in " + countdown(next.inSeconds);
}
const para = (s) => "<p>" + esc(s) + "</p>";
const stat = (name, value) =>
  "<div><small>" + name + "</small>" + esc(value ?? "—") + "</div>";
const row = (a, b) =>
  '<div class="row"><span>' +
  esc(a) +
  "</span><strong>" +
  esc(b) +
  "</strong></div>";
function setup() {
  const h = state.hello,
    n = h?.stage ?? 0;
  const label =
    status === "port_busy"
      ? "Port 29620 is busy"
      : h?.brake
        ? "Reader paused"
        : stale
          ? "Link interrupted"
          : status !== "connected"
            ? "Waiting for DroidDeck"
            : [
                "Connecting",
                "Starting game",
                "Game window found",
                "Ready for a run",
                "Run connected",
              ][n];
  const help = h?.brake
    ? "Turn the companion off and on after three early exits."
    : n >= 3
      ? state.run?.on
        ? "Player one · Read-only link"
        : "Start a run on the upper screen. Your build will appear here."
      : "Launch Warhammer Survivors with this package enabled.";
  return (
    '<div class="hero"><b>' +
    label +
    "</b>" +
    para(help) +
    "</div>" +
    heading("Connection") +
    ["Game launched", "Window detected", "Game data available", "Run active"]
      .map((s, i) => row(s, n > i ? "◆" : "◇"))
      .join("") +
    '<button class="switch" data-hints><b>Hints</b><strong>' +
    (hints ? "ON" : "OFF") +
    "</strong></button>" +
    para(
      "Tap gear for its level or a recipe for its requirements. Stage lists show uncollected unlocks, including any that need prerequisites.",
    ) +
    (h?.off?.length ? para("Unavailable · " + h.off.join(" · ")) : "") +
    para(
      "Companion " +
        (h?.mod ?? "0.2.3") +
        (h?.stamp ? " · Game " + h.stamp : "") +
        " · " +
        artStatus,
    )
  );
}
let icons,
  artStatus = "Reading icons",
  focusId,
  detail = "";
function picture(item, hidden = false) {
  const url = !hidden && iconFor(icons, item);
  const name = hidden ? "?" : item?.name || "?";
  return (
    '<span class="icon">' +
    (url
      ? '<img alt="" src="' + url + '">'
      : esc(
          name
            .split(/\s+/)
            .map((w) => w[0])
            .join("")
            .slice(0, 3),
        )) +
    "</span>"
  );
}
const icon = (id) => picture(items.get(id));
function pips(n, level, preview = false) {
  if (!n || n > 12) return "<strong>" + level + "</strong>";
  return (
    '<span class="pips">' +
    Array.from(
      { length: n },
      (_, i) => {
        const rank = i < level ? "on" : preview && i === level ? "gain" : "";
        return '<i class="' + rank + '"></i>';
      },
    ).join("") +
    "</span>"
  );
}
function previewRank(item, next) {
  const n = item?.levels;
  const from = next?.from ?? 0;
  const label = next ? next.from + " → " + next.to : "New";
  return (
    '<div class="upgrade"><strong>' + label + "</strong>" +
    (n > 1 && n <= 12 && from < n ? pips(n, from, true) : "") +
    "</div>"
  );
}
function rack(title, list, slots, final) {
  const lines = list
    .map(([id, level]) => {
      const item = items.get(id),
        name = item?.name || "Gear " + id;
      return (
        '<button class="slot" data-id="' +
        id +
        '" aria-label="' +
        esc(name).replaceAll('"', "&quot;") +
        " level " +
        level +
        '">' +
        icon(id) +
        (final ? '<span class="gear-name">' + esc(name) + "</span>" : "") +
        pips(item?.levels, level) +
        "</button>"
      );
    })
    .join("");
  return (
    "<div>" +
    heading(title + "  " + list.length + " / " + (slots ?? 6)) +
    (final ? '<section class="rack final">' : '<section class="rack">') +
    lines +
    (final && !list.length ? para("None") : "") +
    '<div class="slot blank"><span class="icon"></span></div>'.repeat(
      final ? 0 : Math.max(0, Math.min(6, slots ?? 6) - list.length),
    ) +
    "</section></div>"
  );
}
function discoveries(compact = false) {
  const m = state.map;
  if (!m || m.stage !== state.run.stage)
    return para("Reading stage discoveries…");
  if (!m.missing.length)
    return row("Stage discoveries", m.total ? "All found" : "None listed");
  const name = (x) => x.name || x.kind + " #" + x.id;
  if (compact) {
    const one = m.missing.length === 1 && m.missing[0];
    return (
      '<button class="find" data-tab="Ahead" data-discoveries>' +
      (one?.art ? picture(one) : "") +
      "<b>" + esc(m.missing.map(name).join(" · ")) + "</b><small>" +
      (one ? esc(one.kind) : m.missing.length) + " ›</small></button>"
    );
  }
  return m.missing
    .map(
      (x) =>
        '<div class="find">' +
        (x.art ? picture(x) : "") +
        "<b>" +
        esc(name(x)) +
        "</b><small>" +
        esc(x.kind) +
        "</small></div>",
    )
    .join("");
}
function stageName(name) {
  if (!name || !/^WS_(40K|AOS)_/.test(name)) return name;
  return name.replace(/^WS_(40K|AOS)_/, "").toLowerCase()
    .replaceAll("_", " ").replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}
function build(g, b, events, final) {
  let html = final
    ? '<div class="recap"><small>Last run</small><b>' +
      esc(stageName(state.run.name) || "Stage unavailable") + "</b></div>"
    : "";
  if (!b) return html + para(final ? "No equipment recorded." : "Reading loadout…");
  html +=
    '<div class="grid">' +
    rack("Weapons", b.weapons, b.weaponSlots, final) +
    rack("Passives", b.passives, b.passiveSlots, final) +
    "</div>";
  const chosen = focusId != null && g.held.has(focusId);
  if (chosen)
    html += row(
      nameOf(g, focusId),
      "Lv " + g.held.get(focusId) + " / " + (items.get(focusId)?.levels ?? "?"),
    );
  if (final || !hints) return html;
  const next = events?.[0];
  html +=
    '<div class="grid summary"><div>' +
    heading("Next event") +
    (next
      ? row(next.name, clock(next.at))
      : para(events ? "No more events" : "Reading schedule…")) +
    "</div><div>" +
    heading("Still to find") +
    discoveries(true) +
    "</div></div>";
  const list = recipes(g);
  html += scheduleHeading("Evolutions");
  if (!list.length) return html + para("No evolution for the current loadout.");
  html += '<div class="recipes">';
  let explanation = "";
  for (const r of list) {
    const hint = recipeHint(g, r);
    const selected = r.result === detail;
    if (selected) explanation = para(nameOf(g, r.result) + " · " + hint.detail);
    const hide = secret(g, r.result) && !shown.has(r.result);
    html +=
      '<button class="recipe ' +
      (r.state === "ready" ? "best" : r.state) +
      '" aria-pressed="' +
      selected +
      '" data-show="' +
      r.result +
      '">' +
      r.parts
        .map(
          (p) =>
            '<span class="' +
            (p.level == null ? "need" : "") +
            '">' +
            icon(p.id) +
            "</span>",
        )
        .join("+") +
      " → " +
      picture(items.get(r.result), hide) +
      '<span class="hint"><b>' +
      esc(hint.label) +
      "</b>" +
      (hint.item ? "<span>" + esc(hint.item) + "</span>" : "") +
      "</span></button>";
  }
  return html + "</div>" + explanation;
}
function waves(events) {
  if (!events)
    return para("Waiting for the stage schedule.") + heading("Still to find") + discoveries();
  return (
    '<div class="next">' +
    scheduleHeading("Next event") +
    (events.length ? row(events[0].name, clock(events[0].at)) : para("No further events listed.")) +
    "</div>" +
    heading("Stage schedule · estimated") +
    events
      .slice(1)
      .map((e) => row(e.name, clock(e.at)))
      .join("") +
    heading("Still to find") +
    discoveries()
  );
}
function offer(g, cards) {
  return (
    heading("Level up · choose on the top screen") +
    choices(g, cards, hints)
      .map(({ card: c, next, leads, best }, i) => {
        const gear = c.kind === "gear",
          item = gear ? items.get(c.id) : null;
        return (
          '<div class="card choice ' +
          (best ? "best" : "") +
          '"><small>' +
          (i + 1) +
          "</small>" +
          picture(item ?? c) +
          "<div><b>" +
          esc(
            item?.name ||
              c.name ||
              (gear
                ? "Gear " + c.id
                : c.kind === "limit"
                  ? "Limitless"
                  : "Pickup"),
          ) +
          "</b>" +
          (leads ? para((best ? "Suggested · " : "") + leads) : "") +
          "</div>" +
          (gear ? previewRank(item, next) : "") +
          "</div>"
        );
      })
      .join("")
  );
}
const previous = {};
function show(id, html) {
  if (previous[id] !== html) {
    $(id).innerHTML = html;
    previous[id] = html;
  }
}
function draw() {
  const r = state.run,
    live = r?.on,
    final = r?.on === false && (r.time != null || r.stage != null || r.level != null),
    b = state.build,
    cards = live && state.offer?.open && state.offer.cards?.length;
  const tabs = live
    ? [
        "Build",
        ...(cards ? ["Level up"] : []),
        ...(hints ? ["Ahead"] : []),
        "Setup",
      ]
    : final ? ["Last run", "Setup"] : ["Setup"];
  const tab =
    cards && auto ? "Level up" : tabs.includes(selected) ? selected : tabs[0];
  const g = b && gear(items, b, state.pool),
    schedule = live && hints && (tab === "Build" || tab === "Ahead"),
    events = schedule && timeline(r, state.chests);
  show(
    "strip",
    live || final
      ? stat("Time", r.time != null ? clock(r.time) : "—") +
          stat("Level", r.level) +
          (live ? stat("HP", r.hp) : "") +
          stat("Kills", r.kills) +
          stat("Gold", r.gold)
      : brand,
  );
  $("warning").hidden = !live || (!stale && status === "connected");
  $("warning").textContent = "Link interrupted · Last known values";
  show(
    "panel",
    tab === "Setup"
      ? setup()
      : tab === "Ahead"
        ? waves(events)
        : tab === "Level up" && g
          ? offer(g, state.offer.cards)
          : build(g, b, events, final),
  );
  const chest = schedule && $("chest");
  if (chest) {
    const next = ahead(r, state.chests)?.next;
    const label = chestText(next, tab === "Ahead");
    if (label !== chest.textContent) chest.textContent = label;
  }
  if (tab !== current) $("panel").scrollTop = 0;

  current = tab;
  $("tabs").hidden = tabs.length === 1;
  $("tabs").style.display = tabs.length > 1 ? "flex" : "none";
  show(
    "tabs",
    tabs
      .map(
        (t) =>
          '<button data-tab="' +
          t +
          '" aria-current="' +
          (t === tab) +
          '">' +
          t +
          "</button>",
      )
      .join(""),
  );
}
document.addEventListener("click", (e) => {
  const button = e.target.closest("button");
  if (!button) return;
  const d = button.dataset;
  if (d.tab) {
    selected = d.tab;
    auto = !state.offer?.open;
  }
  if ("hints" in d) {
    hints = !hints;
    try {
      localStorage.setItem("hints", hints ? "on" : "off");
    } catch {}
  }
  if (d.id) focusId = focusId === Number(d.id) ? undefined : Number(d.id);
  if (d.show) {
    const id = Number(d.show);
    detail = detail === id ? "" : id;
    shown.add(id);
  }
  draw();
  if ("discoveries" in d) $("panel").scrollTop = $("panel").scrollHeight;
  if (d.show && detail !== "")
    document.querySelector(".recipes + p")?.scrollIntoView({ block: "nearest" });
});
deck?.onStatus((s) => {
  status = s;
  draw();
});
deck?.onMessage((raw) => {
  let m;
  try {
    m = JSON.parse(raw);
  } catch {
    return;
  }
  if (m?.v !== 1) return;
  if (m.session !== state.session) {
    state = { session: m.session };
    items = new Map();
    shown.clear();
    focusId = undefined;
    detail = "";
    selected = "Build";
    auto = true;
  }
  last = Date.now();
  status = "connected";
  stale = false;
  if (m.t === "offer" && !m.open) {
    auto = true;
    if (selected === "Level up") selected = "Build";
  }
  // Stage and stat fields can disappear before the last sample as a scene unloads.
  if (m.t === "run" && m.on === false && state.run) m = { ...state.run, ...m };
  if (m.t === "run" && state.run?.on !== m.on) {
    // The reader keeps the last stats and equipment until the next mission.
    // A fresh process sends only {on:false} before its first run.
    delete state.offer;
    if (m.on) delete state.build;
    delete state.map;
    delete state.chests;
    delete state.pool;
    selected = m.on ? "Build" : "Last run";
    auto = true;
    shown.clear();
    focusId = undefined;
    detail = "";
  }
  if (m.t === "items") items = new Map(m.list.map((x) => [x.id, x]));
  state[m.t] = m;
  draw();
});
setInterval(() => {
  if (last && Date.now() - last > 6500 && !stale) {
    stale = true;
    draw();
  }
}, 1500);
draw();

async function loadArt() {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const url = await deck.gameFileUrl(
        "WarhammerSurvivors_Data/resources.assets",
      );
      icons = await readIcons(url);
      artStatus = icons.size + " icons";
      draw();
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
    }
  }
  artStatus = "Icons unavailable";
  draw();
}
if (deck) loadArt();
