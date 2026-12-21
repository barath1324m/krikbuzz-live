// Server-side adapter for public match listings. Only export scoreboard fields.
function matchStatus(m) {
  const labels = [m.statusText, m.statusEng, m.status].filter(Boolean);
  const finished =
    m.state === "POST" ||
    m.isCancelled ||
    !!m.winnerTeamId ||
    labels.some((text) =>
      /\b(match (?:over|ended|finished|drawn|abandoned|cancelled)|won by|won the match|no result)\b|^result$/i.test(
        text.trim(),
      ),
    );
  const uncovered = labels.some((text) => /not covered live/i.test(text));
  return {
    finished,
    coverage: uncovered ? "unavailable" : "live",
    status:
      labels.find((text) => !/^live$|not covered live/i.test(text)) ||
      (finished
        ? "Match over"
        : uncovered
          ? "Live updates unavailable"
          : "Live"),
  };
}
async function load(date) {
  const base = "https://www.espncricinfo.com";
  const card = date?.startsWith("/series/");
  const url = card
    ? date
    : date
      ? "/live-cricket-match-results?date=" + date
      : "/live-cricket-score";
  async function page(path, timeout = 14000) {
    const response = await fetch(base + path, {
      signal: AbortSignal.timeout(timeout),
    });
    if (!response.ok) throw Error("Feed returned " + response.status);
    const html = await response.text();
    const script = html.match(
      /<script id=.__NEXT_DATA__.[^>]*>(.*?)<\/script>/s,
    );
    return JSON.parse(script[1]).props.appPageProps.data;
  }
  const data = await page(url);
  if (card) {
    const { match: m, content: c } = data;
    const name = (p) => p?.longName || p?.name;
    const players = new Map();
    const squads = (c.matchPlayers?.teamPlayers || []).map((t) => ({
      team: name(t.team),
      type: t.type,
      players: (t.players || [])
        .filter((p) => !p.isWithdrawn)
        .map((p) => {
          players.set(p.player.id, name(p.player));
          return [
            name(p.player),
            p.playerRoleType,
            p.player.headshotImageUrl || p.player.imageUrl,
          ];
        }),
    }));
    let recent = [];
    if (m.hasCommentary) {
      try {
        const feed = await page(
          url.replace(/full-scorecard$/, "ball-by-ball-commentary"),
          6000,
        );
        recent = (feed.content?.comments || [])
          .filter(
            (b) => b.batsmanPlayerId && b.bowlerPlayerId && b.totalRuns != null,
          )
          .slice(0, 24)
          .map((b) => ({
            id: b.id,
            innings: b.inningNumber,
            over: b.oversActual,
            batter: players.get(b.batsmanPlayerId),
            bowler: players.get(b.bowlerPlayerId),
            runs: b.totalRuns,
            wicket: b.isWicket,
            extra: b.wides
              ? "wide"
              : b.noballs
                ? "no ball"
                : b.legbyes
                  ? "leg bye"
                  : b.byes
                    ? "bye"
                    : null,
          }));
      } catch {
        /* Scorecards can be available without a commentary feed. */
      }
    }
    const innings = [...(c.innings || []), ...(c.superOverInnings || [])]
      .filter((i) => i.isBatted || i.runs != null)
      .map((i) => ({
        team: name(i.team),
        short: i.team.abbreviation,
        runs: i.runs,
        wickets: i.wickets,
        overs: i.overs,
        balls: i.balls,
        number: i.inningNumber,
        limit: i.totalBalls,
        perOver: i.ballsPerOver || 6,
        current: i.isCurrent,
        stand: i.inningPartnerships?.find((p) => p.isLive)?.runs,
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
          b.currentType,
          b.isOut,
          b.battedType,
        ]),
        bowl: (i.inningBowlers || []).map((b) => [
          name(b.player),
          b.overs,
          b.maidens,
          b.conceded,
          b.wickets,
          b.economy,
          b.currentType,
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
          o.isComplete,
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
        recent,
        squads,
        id: m.objectId,
        scores: m.teams.map((t) => ({
          name: name(t.team),
          short: t.team.abbreviation,
          score: t.score,
          detail: t.scoreInfo,
        })),
        ...matchStatus(m),
        checked: Date.now(),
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
    .filter(
      (m) =>
        (date ? m.state === "POST" : ["LIVE", "POST"].includes(m.state)) &&
        m.teams.length === 2,
    )
    .map((m) => ({
      id: m.objectId,
      title: m.title,
      highlights: m.highlightsUrl || null,
      series: m.series.name,
      format: m.format,
      date: (date ? m.endDate : m.startDate)?.slice(0, 10),
      venue: m.ground?.name,
      ...matchStatus(m),
      updated: m.generatedAt,
      teams: m.teams.map((t) => ({
        logo: t.team.imageUrl || t.team.image?.url,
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
module.exports = { matchStatus };
if (process.argv[1] === "-" || require.main === module)
  load(process.argv[2]).catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
