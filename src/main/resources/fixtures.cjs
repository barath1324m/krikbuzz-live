// Server-side adapter for public match listings. Only export scoreboard fields.
async function load(date) {
  const base = "https://www.espncricinfo.com";
  const card = date?.startsWith("/series/");
  const url = card
    ? date
    : date
      ? "/live-cricket-match-results?date=" + date
      : "/live-cricket-score";
  const response = await fetch(base + url, {
    signal: AbortSignal.timeout(14000),
  });
  if (!response.ok) throw Error("Feed returned " + response.status);
  const html = await response.text();
  const script = html.match(/<script id=.__NEXT_DATA__.[^>]*>(.*?)<\/script>/s);
  const data = JSON.parse(script[1]).props.appPageProps.data;
  if (card) {
    const { match: m, content: c } = data;
    const name = (p) => p?.longName || p?.name;
    const innings = [...(c.innings || []), ...(c.superOverInnings || [])]
      .filter((i) => i.isBatted || i.runs != null)
      .map((i) => ({
        team: name(i.team),
        short: i.team.abbreviation,
        runs: i.runs,
        wickets: i.wickets,
        overs: i.overs,
        balls: i.balls,
        target: i.target,
        extras: i.extras,
        byes: i.byes,
        legbyes: i.legbyes,
        wides: i.wides,
        noballs: i.noballs,
        penalties: i.penalties,
        bat: (i.inningBatsmen || []).map((b) => [
          name(b.player),
          b.runs,
          b.balls,
          b.fours,
          b.sixes,
          b.strikerate,
          b.dismissalText?.long?.trim() ||
            (b.battedType === "yes" && !b.isOut ? "Not out" : b.battedType),
        ]),
        bowl: (i.inningBowlers || []).map((b) => [
          name(b.player),
          b.overs,
          b.maidens,
          b.conceded,
          b.wickets,
          b.economy,
        ]),
        falls: (i.inningFallOfWickets || []).map((w) => [
          name(w.dismissalBatsman),
          w.fowRuns,
          w.fowWicketNum,
          w.fowOvers,
        ]),
        oversLog: (i.inningOvers || []).map((o) => [
          o.overNumber,
          o.overRuns,
          o.overWickets,
          o.totalRuns,
          o.totalWickets,
        ]),
        partnerships: (i.inningPartnerships || []).map((p) => [
          name(p.player1),
          name(p.player2),
          p.runs,
          p.balls,
        ]),
      }));
    process.stdout.write(
      JSON.stringify({
        innings,
        finished: m.state === "POST",
        checked: Date.now(),
        status: m.statusText || m.statusEng,
        player: name(
          c.matchPlayerAwards?.find((a) => a.type === "PLAYER_OF_MATCH")
            ?.player,
        ),
        toss: name(m.teams.find((t) => t.team.id === m.tossWinnerTeamId)?.team),
      }),
    );
    return;
  }
  const matches = (data.content || data.data.content).matches;
  const rows = matches
    .filter((m) => m.state === (date ? "POST" : "LIVE") && m.teams.length === 2)
    .map((m) => ({
      id: m.objectId,
      title: m.title,
      series: m.series.name,
      format: m.format,
      date: (date ? m.endDate : m.startDate)?.slice(0, 10),
      venue: m.ground?.name,
      status: m.statusText || m.statusEng || m.status,
      updated: m.generatedAt,
      teams: m.teams.map((t) => ({
        name: t.team.longName || t.team.name,
        short: t.team.abbreviation,
        score: t.score,
        detail: t.scoreInfo,
        batting: t.isLive,
      })),
      card:
        m.series.slug +
        "-" +
        m.series.objectId +
        "/" +
        m.slug +
        "-" +
        m.objectId,
    }));
  process.stdout.write(JSON.stringify({ matches: rows, checked: Date.now() }));
}
load(process.argv[2]).catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
