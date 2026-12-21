// Server-side adapter for public match listings. Only export scoreboard fields.
async function load(date) {
  const base = "https://www.espncricinfo.com";
  const url = date
    ? "/live-cricket-match-results?date=" + date
    : "/live-cricket-score";
  const response = await fetch(base + url, {
    signal: AbortSignal.timeout(14000),
  });
  if (!response.ok) throw Error("Feed returned " + response.status);
  const html = await response.text();
  const script = html.match(/<script id=.__NEXT_DATA__.[^>]*>(.*?)<\/script>/s);
  const data = JSON.parse(script[1]).props.appPageProps.data;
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
      link:
        base +
        "/series/" +
        m.series.slug +
        "-" +
        m.series.objectId +
        "/" +
        m.slug +
        "-" +
        m.objectId +
        "/" +
        (date ? "full-scorecard" : "live-cricket-score"),
    }));
  process.stdout.write(JSON.stringify({ matches: rows, checked: Date.now() }));
}
load(process.argv[2]).catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
