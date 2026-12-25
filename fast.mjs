const name = (s) =>
  s
    ?.toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .replace(/^keralam$/, "kerala");
export function sameGame(m, e) {
  return (
    e?.teams?.length === 2 &&
    Math.abs(Date.parse(m.start) - Date.parse(e.date)) <= 1800000 &&
    new Set(e.teams.map(name)).size === 2 &&
    m.teams.every((t) => e.teams.some((n) => name(n) === name(t.name)))
  );
}
export function combine(m, feed) {
  if (!feed || m.finished || !sameGame(m, feed) || !feed.innings.length)
    return m;
  const previous = m.innings || [],
    list = [];
  for (const line of feed.innings) {
    const team = m.teams.find((t) => name(t.name) === name(line.team))?.name;
    const old = previous.find((i) => name(i.team) === name(team));
    if (
      !team ||
      line.number !== list.length + 1 ||
      line.perOver !== 6 ||
      line.balls < (old?.balls || 0) ||
      line.runs < (old?.runs || 0) ||
      line.wickets < (old?.wickets || 0)
    )
      return m;
    const overs = Math.floor(line.balls / 6) + "." + (line.balls % 6);
    const base =
      old?.balls === line.balls &&
      old.runs === line.runs &&
      old.wickets === line.wickets
        ? old
        : { bat: [], bowl: [], falls: [], partnerships: [], oversLog: [] };
    list.push({ ...base, ...line, team, overs });
  }
  if (previous.some((i) => !list.some((j) => name(i.team) === name(j.team))))
    return m;
  const recent = feed.balls.filter((b) => {
    const i = list[b.innings - 1];
    return i && name(i.team) === name(b.team) && b.legal <= i.balls;
  });
  // Never let an older commentary window override a newer scoreboard.
  const stale = new Set();
  for (const i of list) {
    const latest = recent.find((b) => b.innings === i.number);
    if (
      latest &&
      (latest.legal !== i.balls ||
        latest.score !== i.runs ||
        latest.wickets !== i.wickets)
    )
      stale.add(i.number);
  }
  const teams = m.teams.map((t) => {
    const i = list.find((i) => t.name === i.team);
    return i
      ? { ...t, score: i.runs + "/" + i.wickets + " (" + i.overs + ")" }
      : t;
  });
  return {
    ...m,
    teams,
    innings: list,
    fastBalls: recent.map((b) =>
      stale.has(b.innings) ? { ...b, score: null } : b,
    ),
    checked: feed.checked,
    status: feed.status || m.status,
    finished: feed.finished,
  };
}
export function watch(m, receive) {
  let timer,
    game,
    latest,
    stopped = false,
    pending = false;
  const controller = new AbortController();
  async function get(url) {
    // The delivery adapter runs on Vercel even when Spring serves the UI.
    if (location.hostname === "krikbuzz-live-api-keby.onrender.com")
      url = "https://krikbuzz-live-six.vercel.app" + url;
    const r = await fetch(url, {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(9500)]),
    });
    if (!r.ok) throw Error("Feed unavailable");
    return r.json();
  }
  async function poll() {
    if (pending || stopped) return;
    pending = true;
    let delay = 30000;
    try {
      if (document.hidden) return;
      if (!game) {
        const matches = (await get("/api/deliveries")).filter((e) =>
          sameGame(m, e),
        );
        if (matches.length !== 1) {
          delay = 90000;
          return;
        }
        game = matches[0];
      }
      const d = await get(
        "/api/deliveries?league=" + game.league + "&event=" + game.event,
      );
      if (stopped || d.event !== game.event || !sameGame(m, d)) return;
      delay = game.limited && !d.balls.length ? 30000 : 5000;
      const tail = d.innings.at(-1),
        old = latest?.innings.at(-1);
      if (
        !tail ||
        (old &&
          (old.number > tail.number ||
            (old.number === tail.number &&
              (old.balls > tail.balls ||
                old.runs > tail.runs ||
                old.wickets > tail.wickets))))
      )
        return;
      if (latest && latest.checked >= d.checked) return;
      latest = d;
      receive(d);
      if (d.finished) stopped = true;
    } catch {
    } finally {
      pending = false;
      if (!stopped && !document.hidden) timer = setTimeout(poll, delay);
    }
  }
  function resume() {
    clearTimeout(timer);
    if (!stopped && !document.hidden) poll();
  }
  document.addEventListener("visibilitychange", resume);
  poll();
  return () => {
    stopped = true;
    clearTimeout(timer);
    controller.abort();
    document.removeEventListener("visibilitychange", resume);
  };
}
