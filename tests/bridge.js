// Stand-in for the local Android transport only. No game or device inputs.
window.droiddeck = {
  onStatus() {},
  gameFileUrl: () => parent.artUrl || (window.withArt ? "/icons" : new Promise(() => {})),
  onMessage(fn) {
    window.feed = (message) => fn(JSON.stringify(message));
    const query = new URLSearchParams(location.search);
    if (!query.has("step")) return;
    const run = window.runs.find((r) => r.campaign === query.get("campaign")) || window.runs[0];
    const stop = Number(query.get("step"));
    for (const step of run.steps.slice(0, stop + 1)) step.messages.forEach(window.feed);
    setInterval(() => window.feed({ t: "beat", v: 1, session: "fixture" }), 2000);
  },
};
