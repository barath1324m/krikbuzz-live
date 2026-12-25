// Only relay match facts, never provider commentary text or media.
const origin = "https://site.api.espn.com/apis/";
const numeric = (v) => typeof v === "string" && /^\d{1,10}$/.test(v);
const valid = (v) => Number.isSafeInteger(v) && v >= 0;
async function get(path) {
  const r = await fetch(origin + path, { signal: AbortSignal.timeout(6500) });
  if (!r.ok) throw Error("Feed unavailable");
  return r.json();
}
function index(data) {
  return (data.sports.find((s) => s.slug === "cricket")?.leagues || []).flatMap(
    (l) =>
      l.events
        .filter(
          (e) =>
            e.status === "in" &&
            numeric(e.id) &&
            numeric(l.id) &&
            e.competitors.length === 2,
        )
        .map((e) => ({
          league: l.id,
          event: e.id,
          date: e.date,
          teams: e.competitors.map((t) => t.displayName),
          limited: e.updatesOnly,
        })),
  );
}
function players(data, team, period) {
  const bat = [],
    bowl = [];
  for (const side of data.rosters || [])
    for (const p of side.roster || []) {
      const player = p.athlete?.displayName;
      if (!player) continue;
      for (const line of p.linescores || []) {
        if (line.period !== period) continue;
        const s = Object.fromEntries(
          (line.statistics?.categories || []).flatMap((g) =>
            g.stats.map((v) => [v.name, v.value]),
          ),
        );
        if (side.team.displayName === team && s.batted && valid(s.runs)) {
          bat.push([
            s.battingPosition,
            [
              player,
              s.runs,
              s.ballsFaced,
              s.fours,
              s.sixes,
              s.strikeRate,
              s.notouts ? "Not out" : s.dismissalCard || "Out",
              null,
              false,
              s.notouts ? "yes" : "no",
            ],
          ]);
        } else if (
          side.team.displayName !== team &&
          s.bowled &&
          valid(s.balls)
        ) {
          bowl.push([
            s.bowlingPosition,
            [player, s.overs, s.maidens, s.conceded, s.wickets, s.economyRate],
          ]);
        }
      }
    }
  const order = (rows) => rows.sort((a, b) => a[0] - b[0]).map((r) => r[1]);
  return {
    ...(bat.length ? { bat: order(bat) } : {}),
    ...(bowl.length ? { bowl: order(bowl) } : {}),
  };
}
function summary(data, event) {
  const c = data.header.competitions.find((c) => String(c.id) === event);
  if (!c || c.competitors.length !== 2) throw Error("Wrong match");
  const teams = c.competitors.map((t) => t.team.displayName);
  const balls = [];
  for (const b of Object.values(c.commentaries || {})) {
    const i = b.innings,
      o = b.over;
    if (
      !i ||
      !o ||
      !b.bowler?.athlete ||
      !b.batsman?.athlete ||
      !b.team ||
      !i.number ||
      !b.id ||
      ![i.balls, i.runs, i.wickets, b.scoreValue, b.sequence].every(valid)
    )
      continue;
    const team = c.competitors.find((t) => String(t.id) === String(b.team.id))
      ?.team.displayName;
    if (!team) continue;
    balls.push({
      id: String(b.id),
      sequence: b.sequence,
      team,
      innings: i.number,
      score: i.runs,
      wickets: i.wickets,
      legal: i.balls,
      over: o.actual,
      runs: b.scoreValue,
      wicket: !!b.dismissal?.dismissal,
      boundary: b.boundary ? b.scoreValue : 0,
      extra: o.wide
        ? "wide"
        : o.noBall
          ? "no ball"
          : o.byes
            ? "bye"
            : o.legByes
              ? "leg bye"
              : null,
      batter: b.batsman.athlete.displayName || b.batsman.athlete.name,
      bowler: b.bowler.athlete.displayName || b.bowler.athlete.name,
      stamp: b.bbbTimestamp || null,
    });
  }
  balls.sort(
    (a, b) =>
      b.innings - a.innings ||
      b.sequence - a.sequence ||
      Number(b.id) - Number(a.id),
  );
  const innings = [];
  for (const t of c.competitors)
    for (const l of t.linescores || []) {
      const stats = Object.fromEntries(
        (l.statistics?.categories || []).flatMap((g) =>
          g.stats.map((s) => [s.name, Number(s.value)]),
        ),
      );
      if (![stats.balls, l.runs, l.wickets].every(valid) || !l.period) continue;
      innings.push({
        team: t.team.displayName,
        number: l.period,
        runs: l.runs,
        wickets: l.wickets,
        balls: stats.balls,
        perOver: stats.bpo || 6,
        limit: stats.ballLimit || 0,
        target: l.target || 0,
        extras: stats.extras,
        ...players(data, t.team.displayName, l.period),
      });
    }
  innings.sort((a, b) => a.number - b.number);
  return {
    event,
    date: c.date,
    teams,
    innings,
    balls,
    checked: Date.now(),
    finished: c.status.type.state === "post",
    status: c.status.summary,
  };
}
module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "https://krikbuzz-live-api-keby.onrender.com");
  const { league, event } = req.query;
  if (
    (league !== undefined || event !== undefined) &&
    !(numeric(league) && numeric(event))
  )
    return res.status(400).end();
  try {
    const result = event
      ? summary(
          await get(
            "site/v2/sports/cricket/" + league + "/summary?event=" + event,
          ),
          event,
        )
      : index(
          await get(
            "personalized/v2/scoreboard/header?sport=cricket&region=in&tz=Asia/Calcutta",
          ),
        );
    res.setHeader(
      "Cache-Control",
      "public, max-age=0, s-maxage=" + (event ? 4 : 60),
    );
    return res.json(result);
  } catch {
    res.setHeader("Cache-Control", "public, s-maxage=15");
    return res.status(503).json({ error: "Delivery feed unavailable" });
  }
};
module.exports.summary = summary;
module.exports.index = index;
