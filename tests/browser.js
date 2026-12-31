const screenFrame = document.querySelector("iframe");
const check = (ok, detail) => {
  if (!ok) throw Error(detail);
};
const frame = screenFrame.contentWindow;
const $ = (s) => frame.document.querySelector(s);
const all = (s) => [...frame.document.querySelectorAll(s)];
const tap = (tab) => $(`[data-tab="${tab}"]:not([data-discoveries])`).click();
const shown = () => $('#tabs [aria-current="true"]').textContent;
const chest = () => $("#chest")?.textContent;
function fit(where) {
  const panel = $("#panel");
  check(
    panel.scrollHeight <= panel.clientHeight + 1,
    where + " height " + panel.scrollHeight + " > " + panel.clientHeight,
  );
  check(panel.scrollWidth <= panel.clientWidth, where + " horizontal overflow");
}
async function run({ campaign, steps }, height) {
  const aos = campaign === "aos";
  const starter = aos ? "Tempest Axes" : "Chainsword";
  screenFrame.height = height;
  const start = steps[1].messages;
  const map = start.find((m) => m.t === "map");
  const items = start.find((m) => m.t === "items").list;
  let picks = 0,
    preview,
    current;
  for (const [index, { input, messages }] of steps.entries()) {
    for (const m of messages) {
      if (m.t === "run") current = m;
      frame.feed({ ...m, session: campaign + height });
    }
    const where = campaign + " " + height + " " + input;
    if (input === "menu") check(shown() === "Setup" && !$(".recap"), where);
    if (input === "start") {
      if (frame.withArt && index === 1) {
        for (let i = 0; i < 150 && !$(".slot img"); i++)
          await new Promise((resolve) => setTimeout(resolve, 50));
        check($(".slot img"), where + " missing starter art");
      }
      check(shown() === "Build" && !$(".recap"), where + " reset");
      check($(".slot").getAttribute("aria-label") === starter + " level 1", where + " gear");
      check(chest() === "Evolution chest · Boss in 1:00" && $(".recipe"), where + " schedule/recipe");
      if (map.missing.length) {
        if (map.missing.some((x) => x.kind === "Relic")) {
          const names = $("[data-discoveries] b").textContent.split(" · ");
          check(names.includes("Astropathic Relay"), where + " compact relic");
        }
        $("[data-discoveries]").click();
        check(shown() === "Ahead" && $("#panel").scrollTop > 0, where + " checklist");
        check(
          $(".next").getBoundingClientRect().top <= $("#panel").getBoundingClientRect().top + 2,
          where + " next event moved",
        );
        check(
          all(".find b")
            .map((e) => e.textContent)
            .join() === map.missing.map((x) => [x.name, x.surname].filter(Boolean).join(" ")).join(),
          where + " discoveries",
        );
        tap("Build");
      } else check($(".summary").textContent.includes("All found"), where + " completed");
      check($("#panel").scrollTop === 0, where + " scroll reset");
      if (index === 1) {
        $(".recipe").click();
        check($(".recipes + p").textContent.includes(items[4].name), where + " hidden result");
        $(".recipe").click();
      }
    }
    if (input === "time 45") {
      tap("Ahead");
      check(chest().endsWith("0:15") && $(".next strong").textContent === "01:00", where);
      tap("Build");
    }
    if (input.startsWith("offer")) {
      const order = input.split(" ").slice(1).map(Number);
      const rows = all(".choice");
      check(shown() === "Level up" && rows.length === 4, where + " four choices");
      for (const [i, row] of rows.entries()) {
        check(row.querySelector("b").textContent === items[order[i] - 1].name, where + " order");
        check(row.querySelectorAll("i.gain").length === 1, where + " preview");
        if (frame.withArt) check(row.querySelector("img"), where + " card art");
      }
      const held = rows[order.indexOf(1)];
      check(held.querySelectorAll("i.on").length === (picks ? 2 : 1), where + " owned ranks");
      preview = $("#panel").innerHTML;
    }
    if (input === "pause") {
      check($("#panel").innerHTML === preview, where + " preview changed");
      tap("Build");
      const before = chest();
      frame.feed({ t: "beat", session: campaign + height, v: 1 });
      check(before && chest() === before, where + " paused countdown");
      tap("Level up");
    }
    if (input.startsWith("pick")) {
      picks++;
      check(shown() === "Build" && !$("i.gain") && all(".rack i.on").length === picks + 1, where);
    }
    if (input === "time 59") check(chest().endsWith("0:01"), where);
    if (input === "time 60") check(chest().endsWith(" now"), where);
    if (input === "time 65") check(chest().endsWith(aos ? "5:55" : "8:55"), where);
    if (input === "end") {
      check(shown() === "Last run" && !$("#chest") && !$(".summary"), where);
      check(
        $(".recap b").textContent === (aos ? "The Great Parch" : "Imperial Bastion"),
        where + " stage",
      );
      check(
        $(".final").textContent.includes(starter) && all(".final i.on").length === 4,
        where + " gear",
      );
      const totals = all("header div")
        .map((n) => n.lastChild.textContent)
        .join();
      check(totals === ["01:23", "4", current.kills, current.gold].join(), where + " totals");
      tap("Setup");
      tap("Last run");
    }
    fit(where);
  }
  return (
    campaign + " " + height + "px, " + steps.length + " steps, " + map.missing.length + " discoveries"
  );
}
async function verify() {
  const tests = [];
  try {
    for (const test of frame.runs) for (const height of [403, 379]) tests.push(await run(test, height));
    await report({ tests });
  } catch (e) {
    await report({ tests, error: e.stack || String(e) });
  }
}
function report(result) {
  document.querySelector("pre").textContent = JSON.stringify(result, null, 2);
  return fetch("/result", { method: "POST", body: JSON.stringify(result) });
}
screenFrame.onload = verify;
screenFrame.src = "/page/index.html";
