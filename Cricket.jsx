import finals from "./finals.json";
import { combine, watch } from "./fast.mjs";
import React, { useState, useEffect } from "react";
import {
  Ground,
  Start,
  useStream,
  mergeFixtures,
  dateIST,
  upcoming,
} from "./Ground.jsx";
import { Fan, Player, Countdown } from "./Fan.jsx";
import Demo from "./Demo.jsx";
import {
  Header,
  Photo,
  Featured,
  Save,
  Classics,
  Media,
  read,
} from "./Home.jsx";
const Pictures = React.createContext({});
import { CalendarDays, Search, ChevronRight, X, RefreshCw } from "lucide-react";
import { Alerts, BallFeed, FanPanel, rate, outcome } from "./MatchRoom.jsx";

const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(
    new Date(),
  );
const dateLabel = (d) =>
  new Date(d + "T12:00:00Z").toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
function Card({ match: m, history, open, saved, toggle, now }) {
  return (
    <section
      className="fixture panel"
      onClick={(e) => {
        if (
          !history &&
          !m.finished &&
          !m.scheduled &&
          !e.target.closest("button,a,input,select,video,dialog") &&
          !window.getSelection()?.toString()
        )
          open(m);
      }}
    >
      <div className="row meta">
        <b>{m.format}</b>
        <span
          className={
            m.finished
              ? "ended"
              : m.coverage === "unavailable"
                ? "uncovered"
                : ""
          }
        >
          {m.scheduled
            ? "UPCOMING"
            : m.finished
              ? "MATCH OVER"
              : m.coverage === "unavailable"
                ? "NO LIVE COVERAGE"
                : "● LIVE"}
        </span>
        {history && dateLabel(m.date)}
        <div className="grow" />
        {m.title !== m.format && !m.series?.endsWith(m.title) ? m.title : ""}
        <Save match={m} saved={saved} toggle={toggle} />
      </div>
      <h3>{m.series}</h3>
      <small>{m.venue}</small>
      {m.teams.map((t) => (
        <div className="row teamLine" key={t.name}>
          <Photo path={t.logo} name={t.name} />
          <strong>{t.name}</strong>
          <div className="grow" />
          <div>
            {t.score || "–"}
            {t.detail && <small>{t.detail}</small>}
          </div>
        </div>
      ))}
      {m.scheduled ? (
        <Start m={m} now={now} />
      ) : (
        <>
          {" "}
          <p>
            {m.finished && /^match over$/i.test(m.status)
              ? "Final score"
              : m.status || "Score pending"}
          </p>
          <button className="openCard" onClick={() => open(m)}>
            {m.finished ? "Full scorecard" : "Match details"}{" "}
            <ChevronRight size={15} />
          </button>
          <Media match={m} />
        </>
      )}
    </section>
  );
}

export default function Cricket({ history, view, requested }) {
  const schedule = view === "schedule",
    ipl = view === "ipl";
  const [backup, calendar] = useState([]),
    [now, clock] = useState(Date.now);
  useEffect(() => {
    if (!schedule) return;
    fetch("/calendar.json")
      .then((r) => r.json())
      .then(calendar)
      .catch(() => {});
    const t = setInterval(() => clock(Date.now()), 30000);
    return () => clearInterval(t);
  }, [schedule]);
  const [saved, favorite] = useState(() => read("savedMatches", {}));
  function toggle(m) {
    const next = { ...saved };
    if (next[m.id]) delete next[m.id];
    else next[m.id] = m;
    favorite(next);
    try {
      localStorage.setItem("savedMatches", JSON.stringify(next));
    } catch {}
  }
  const { pin } = React.useContext(Fan);
  const [selected, open] = useState(() => (view === "follow" ? pin : null));
  const [browse, setBrowse] = useState(false);
  const [liveId, chooseLive] = useState(requested);
  function openMatch(game) {
    if (game.finished || game.scheduled || history) return open(game);
    location.hash = "live?match=" + encodeURIComponent(game.id);
    if (view === "live") {
      chooseLive(game.id);
      setBrowse(false);
      window.scrollTo(0, 0);
    }
  }
  const [results, setResults] = useState([]);
  const [confirmed, confirm] = useState({});
  useEffect(() => {
    if (history || schedule || ipl || import.meta.env.VITE_API_ORIGIN) return;
    const controller = new AbortController();
    async function recent() {
      try {
        const r = await fetch("/api/cricket/history", {
          signal: controller.signal,
        });
        if (r.ok)
          setResults(
            (await r.json()).matches.filter((m) => m.date === today()),
          );
      } catch {
        /* Live listings remain usable independently. */
      }
    }
    recent();
    const interval = setInterval(recent, 180000);
    return () => {
      clearInterval(interval);
      controller.abort();
    };
  }, [history]);
  const [day, date] = useState(""),
    [query, search] = useState(""),
    [format, filter] = useState(""),
    [retry, refresh] = useState(0);
  const [data, set] = useState(null),
    [busy, loading] = useState(true),
    [failed, error] = useState(false);
  const stream = useStream(
    !history && !ipl && data?.source === "CricketData",
    (payload) => {
      set((old) => (old?.checked > payload.checked ? old : payload));
      error(false);
      try {
        localStorage.setItem("cricket4:live", JSON.stringify(payload));
      } catch {}
    },
  );
  const key = ipl
    ? "ipl"
    : history
      ? "history" + (day ? "?date=" + day : "")
      : "live";
  useEffect(() => {
    const controller = new AbortController();
    let timer;
    const cached = read("cricket4:" + key, null);
    if (!stream.epoch && !ipl) set(cached);
    error(false);
    async function update() {
      loading(true);
      try {
        const options = { signal: controller.signal };
        if (ipl) {
          const matches = await fetch("/ipl/index.json", options).then((r) =>
            r.json(),
          );
          set({ matches, source: "Cricsheet" });
          return;
        }
        let r;
        if (!history || !day)
          r = await fetch(
            (import.meta.env.VITE_API_ORIGIN || "") + "/api/scores",
            options,
          ).catch(() => null);
        if (!r?.ok)
          r = await fetch("/api/cricket/" + key, options).catch(() => null);
        if (
          history &&
          day &&
          !r?.ok &&
          finals.some((game) => game.date === day)
        ) {
          if (!controller.signal.aborted)
            set({ source: "ESPNcricinfo · Archived results", matches: finals });
          return;
        }
        if (!r?.ok && history && day)
          r = await fetch(
            (import.meta.env.VITE_API_ORIGIN || "") + "/api/scores",
            options,
          ).catch(() => null);
        const archived = !r?.ok && (history || view === "home");
        if (!r?.ok && !archived) throw Error();
        const payload = archived
          ? { source: "Archived results", matches: [] }
          : await r.json();
        if (archived || (history && payload.source === "CricketData")) {
          const archive = await fetch("/cards/index.json", options)
            .then((r) => r.json())
            .catch(() => ({}));
          const merged = new Map(
            payload.matches.filter((m) => m.finished).map((m) => [m.id, m]),
          );
          for (const game of Object.values(archive))
            merged.set(game.id, { ...merged.get(game.id), ...game });
          for (const game of finals) merged.set(game.id, game);
          payload.matches = [...merged.values()];
        }
        if (controller.signal.aborted) return;
        set((old) =>
          (archived && old?.matches?.length) ||
          (!history && old?.checked > payload.checked) ? old : payload,
        );
        error(archived);
        if (!day && !archived)
          try {
            localStorage.setItem("cricket4:" + key, JSON.stringify(payload));
          } catch {}
      } catch {
        if (!controller.signal.aborted) error(true);
      } finally {
        if (!controller.signal.aborted) {
          loading(false);
          if ((!day || schedule) && !ipl)
            timer = setTimeout(
              update,
              history
                ? 180000
                : view === "live" && stream.status !== "Connected"
                  ? 10000
                  : 31000,
            );
        }
      }
    }
    if (!stream.pause) update();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [key, retry, stream.epoch, stream.pause, stream.status]);
  const byId = new Map(
    (schedule
      ? mergeFixtures(data?.matches || [], backup)
      : data?.matches || []
    ).map((m) => [m.id, m]),
  );
  for (const m of results) if (m.date === today()) byId.set(m.id, m);
  useEffect(() => {
    if (!Object.keys(saved).length) return;
    const next = { ...saved };
    let changed = false;
    for (const m of [...(data?.matches || []), ...results]) {
      const old = next[m.id];
      if (!old || (old.finished && !m.finished)) continue;
      if (
        old.status !== m.status ||
        old.finished !== m.finished ||
        JSON.stringify(old.teams) !== JSON.stringify(m.teams)
      ) {
        next[m.id] = m;
        changed = true;
      }
    }
    if (changed) {
      favorite(next);
      try {
        localStorage.setItem("savedMatches", JSON.stringify(next));
      } catch {}
    }
  }, [results, data]);
  const matches = (
    view === "saved"
      ? Object.values(saved).map((m) => byId.get(m.id) || m)
      : [...byId.values()]
  )
    .map((m) =>
      confirmed[m.id] && !m.finished
        ? { ...m, finished: true, status: confirmed[m.id] }
        : m,
    )
    .filter((m) =>
      schedule ? upcoming(m, now) : view === "saved" || !m.scheduled,
    )
    .filter((m) => !history || (m.date && m.date <= (day || today())))
    .sort((a, b) =>
      schedule
        ? (a.start || a.date + "T23:59").localeCompare(
            b.start || b.date + "T23:59",
          )
        : history
          ? b.date.localeCompare(a.date)
          : Number(a.finished) - Number(b.finished) ||
            Number(/\b(ipl|indian premier league)\b/i.test(b.series)) -
              Number(/\b(ipl|indian premier league)\b/i.test(a.series)) ||
            (a.finished && b.finished && a.date && b.date
              ? b.date.localeCompare(a.date)
              : 0) ||
            Number(b.teams.some((t) => t.score)) -
              Number(a.teams.some((t) => t.score)) ||
            Number(a.coverage === "unavailable") -
              Number(b.coverage === "unavailable"),
    );
  const games = view === "live" ? matches.filter((m) => !m.finished) : [];
  const featured =
    (liveId != null && matches.find((m) => String(m.id) === String(liveId))) ||
    (requested
      ? null
      : games.find((m) => m.innings?.length) ||
        games.find((m) => m.teams.some((t) => t.score)) ||
        games[0]);
  useEffect(() => {
    if (featured && !browse && !busy && !failed && featured.id !== liveId)
      chooseLive(featured.id);
  }, [featured?.id, browse, busy, failed, liveId]);
  if (featured && !browse)
    return (
      <>
        <Header view={view} />
        <main className="wrap liveCentre">
          <div className="liveSelect">
            <strong role="status">
              {failed
                ? "Saved score"
                : stream.status === "Connected"
                  ? "Connected"
                  : "Live scores"}
            </strong>
            {games.length > 1 && (
              <select
                aria-label="Switch live match"
                value={featured.id}
                onChange={(e) =>
                  openMatch(games.find((g) => String(g.id) === e.target.value))
                }
              >
                {games.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.teams.map((t) => t.short || t.name).join(" vs ")} ·{" "}
                    {g.series}
                  </option>
                ))}
              </select>
            )}
            <button onClick={() => setBrowse(true)}>All matches</button>
          </div>
          <Scorecard
            key={featured.id}
            inline
            match={featured}
            stream={stream}
            onFinish={confirm}
            history={false}
          />
        </main>
      </>
    );
  const rows = matches.filter(
    (m) =>
      (view !== "live" || !m.finished) &&
      (view !== "highlights" || m.finished) &&
      (!format || m.format === format) &&
      (!schedule || !day || dateIST(m) === day) &&
      [
        m.series,
        /indian premier league/i.test(m.series) ? "IPL" : "",
        m.venue,
        m.title,
        ...m.teams.flatMap((t) => [t.name, t.short]),
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase().trim()),
  );
  return (
    <>
      <Header view={view} />
      <main className="wrap listing">
        <div className={"tourLinks " + (view === "home" ? "homeQuick" : "")}>
          {view === "home" && (
            <>
              <a href="#live">Live scores</a>
              <a href="#history">History</a>
            </>
          )}
          <a href="#schedule">
            {view === "home" ? "Schedule" : "Upcoming schedule"}
          </a>
          <a href="#ipl">
            {view === "home" ? "IPL replays" : "IPL 2026 · Replays"}
          </a>
          {(schedule || view === "live") && (
            <button
              aria-pressed={query === "IPL"}
              onClick={() => search(query === "IPL" ? "" : "IPL")}
            >
              IPL only
            </button>
          )}
        </div>
        {view === "home" && !(failed && !data) && (
          <a className="demoLink" href="#demo">
            <span>Live demo</span> India vs Australia <b>Play →</b>
          </a>
        )}
        {view === "home" && failed && !data && <Demo embedded />}
        {view === "home" && !(failed && !data) && (
          <Featured
            matches={matches}
            open={openMatch}
            saved={saved}
            toggle={toggle}
            busy={busy}
          />
        )}
        {view === "home" && <Countdown matches={data?.matches || []} />}
        {view === "highlights" && <Classics />}
        <div className="row">
          <h1>
            {{
              schedule: "Upcoming matches · IST",
              ipl: "IPL 2026 · Match archive",
              history: "Match results",
              live: "Live scores",
              saved: "Saved matches",
              highlights: "Today’s recaps",
            }[view] || "Today’s cricket"}
          </h1>
          <div className="grow" />
          <button
            disabled={busy}
            onClick={() => refresh(retry + 1)}
            aria-label="Refresh scores"
          >
            <RefreshCw size={17} />
            {busy ? "Checking…" : "Refresh"}
          </button>
        </div>
        <p role="status">
          {data?.source || "ESPNcricinfo"}{" "}
          {history &&
            data?.source === "CricketData" &&
            " · Recent results and selected finals"}
          {data?.checked &&
            " · Checked " + new Date(data.checked).toLocaleString("en-IN")}
          {ipl && (
            <>
              {" "}
              · Adapted from <a href="https://cricsheet.org/">Cricsheet</a>{" "}
              under <a href="/ipl/LICENSE.txt">ODC-By 1.0</a>
            </>
          )}
          {!history &&
            !ipl &&
            (data?.source
              ? " · Delayed feed · " +
                stream.status +
                (data.next > Date.now()
                  ? " · Next check " +
                    new Date(data.next).toLocaleTimeString("en-IN")
                  : "")
              : " · Refreshes every 31s")}
        </p>
        {data?.source === "CricketData" &&
          Date.now() - data.checked > 3700000 && (
            <p role="alert">
              Saved feed · live coverage is delayed. Check the timestamp before
              relying on these scores.
            </p>
          )}
        {failed && (
          <p role="alert">
            {data
              ? "Showing saved scores. Updates unavailable."
              : "Scores unavailable. Please refresh in a moment."}
          </p>
        )}
        <div className="filters row">
          <label>
            <Search size={18} />
            <input
              type="search"
              placeholder="Search matches"
              aria-label="Search matches"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <select
            aria-label="Match format"
            value={format}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">All formats</option>
            {[...new Set(matches.map((m) => m.format).filter(Boolean))]
              .sort()
              .map((f) => (
                <option key={f}>{f}</option>
              ))}
          </select>
          {schedule && (
            <label>
              <CalendarDays size={16} />
              Date
              <input
                type="date"
                min={today()}
                aria-label="Fixture date"
                value={day}
                onChange={(e) => date(e.target.value)}
              />
            </label>
          )}
          {history && (
            <label>
              <CalendarDays size={16} />
              Through
              <input
                type="date"
                aria-label="Results through"
                min="1877-01-01"
                max={today()}
                value={day || today()}
                onChange={(e) => {
                  if (e.target.validity.valid) {
                    date(e.target.value);
                    filter("");
                  }
                }}
              />
            </label>
          )}
        </div>
        {(data || schedule) && (
          <p>
            {rows.length} {rows.length === 1 ? "match" : "matches"}{" "}
            {history &&
              matches.length > 0 &&
              " · " +
                dateLabel(matches.at(-1).date) +
                " – " +
                dateLabel(matches[0].date)}
          </p>
        )}
        {!data && busy && (
          <div
            role="status"
            aria-label="Loading cricket matches"
            className="fixtures"
          >
            <div className="shimmer" />
            <div className="shimmer" />
            <div className="shimmer" />
          </div>
        )}
        {(data || schedule) && !rows.length && (
          <p className="panel empty">
            {schedule
              ? "No upcoming fixtures for this selection."
              : view === "saved" && !matches.length
                ? "Star a match on Home to save it here."
                : view === "live" && !matches.some((m) => !m.finished)
                  ? "No matches live right now."
                  : matches.length
                    ? "No matches for those filters."
                    : history
                      ? "No results in this period."
                      : "No matches live right now."}{" "}
            <a href="#history">{!history && "View recent results"}</a>
          </p>
        )}
        {requested && !featured && !busy && (
          <p role="status">
            That match is no longer in the live feed. Choose another match or
            check <a href="#history">Match history</a>.
          </p>
        )}
        <div className="fixtures">
          {rows.map((m) => (
            <Card
              key={m.id}
              match={m}
              now={now}
              history={history}
              open={view === "live" || view === "home" ? openMatch : open}
              saved={!!saved[m.id]}
              toggle={toggle}
            />
          ))}
        </div>
        {history && matches.length > 0 && (
          <button
            className="primary older"
            onClick={() => {
              const d = new Date(matches.at(-1).date);
              d.setUTCDate(d.getUTCDate() - 1);
              date(d.toISOString().slice(0, 10));
              filter("");
              window.scrollTo(0, 0);
            }}
          >
            Earlier results
          </button>
        )}
        {view === "home" && <Classics />}
        <p>
          Scores may be delayed. Saved matches show the last known score when
          offline.
        </p>
        {selected && (
          <Scorecard
            stream={stream}
            match={matches.find((m) => m.id === selected.id) || selected}
            onFinish={confirm}
            history={history}
            close={() => {
              open(null);
              if (view === "follow") location.hash = "home";
            }}
          />
        )}
      </main>
    </>
  );
}
import "./fixtures.css";
function Squads({ card }) {
  return card.squads.length ? (
    <div className="squads">
      {card.squads.map((s, k) => (
        <div key={k}>
          <h3>{s.team}</h3>
          <small>{s.type === "PLAYING" ? "Playing XI" : s.type}</small>
          {s.players.map(([name, role, photo], n) => (
            <p key={n}>
              <Photo path={photo} name={name} player />
              {name} <b>{role === "P" ? "" : role}</b>
            </p>
          ))}
        </div>
      ))}
    </div>
  ) : (
    <p>Lineups have not been announced.</p>
  );
}
function Graph({ i }) {
  const max = Math.max(1, ...i.oversLog.map((o) => o[1]));
  return i.oversLog.length ? (
    <>
      <h3>Runs per over</h3>
      <p>Red bars mark overs with a wicket.</p>
      <div className="bars">
        {i.oversLog.map(([n, r, w]) => (
          <div
            key={n}
            title={"Over " + n + " · " + r + " runs · " + w + " wickets"}
          >
            <small>{r}</small>
            <span
              style={{
                height: Math.max(2, (125 * r) / max),
                background: w ? "#ff7889" : "var(--lime)",
              }}
            />
            <small>{n}</small>
          </div>
        ))}
      </div>
    </>
  ) : (
    <p>Over totals unavailable.</p>
  );
}
function Overview({ i, card, dnb, recent, current }) {
  const active = i.bat
    .filter((b) => b[7] || (b[9] === "yes" && b[6] === "Not out"))
    .sort((a, b) => (a[7] || 3) - (b[7] || 3));
  const bowlers = i.bowl.filter((b) => b[6]).sort((a, b) => a[6] - b[6]);
  const last = i.falls.at(-1);
  const lastFive = i.oversLog.slice(-5);
  const remaining = i.limit - i.balls;
  const need = i.target - i.runs;
  const chasing = current && i.target > 0 && need > 0 && remaining > 0;
  const heading = current ? "At the crease" : "Leading batters";
  const top = i.bat
    .filter((b) => b[1] != null)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  const bowling = i.bowl
    .slice()
    .sort((a, b) => b[4] - a[4] || a[3] - b[3])
    .slice(0, 3);
  const bat = current ? active : top;
  const bowl = current && bowlers.length ? bowlers : bowling;
  return (
    <>
      <div className="metrics">
        <div>
          Run rate<strong>{rate(i)}</strong>
        </div>
        {chasing && (
          <div>
            Required rate
            <strong>{((need * i.perOver) / remaining).toFixed(2)}</strong>
          </div>
        )}
        <div>
          Boundaries
          <strong>
            {i.bat.reduce((s, b) => s + (b[3] || 0) + (b[4] || 0), 0)}
          </strong>
        </div>
        {!!lastFive.length && (
          <div>
            Last {lastFive.length} ov
            <strong>
              {lastFive.reduce((s, o) => s + o[1], 0)}/
              {lastFive.reduce((s, o) => s + o[2], 0)}
            </strong>
          </div>
        )}
      </div>
      {chasing && (
        <p>
          {i.team} need {need} from {remaining} balls.
        </p>
      )}
      {!!recent.length && (
        <>
          <div className="ballStrip">
            <small>Recent</small>
            {recent
              .slice(0, 10)
              .reverse()
              .map((b) => (
                <b key={b.id} className={"chip c" + (b.wicket ? "W" : b.runs)}>
                  {b.wicket ? "W" : b.extra ? b.runs + "+" : b.runs}
                </b>
              ))}
          </div>
          {current && <Alerts card={card} />}
        </>
      )}
      <h3>{heading}</h3>
      {bat.length ? (
        <Stats
          labels={["Batter", "R", "B", "4s", "6s", "SR"]}
          rows={bat.map((b) => [
            b[0] + (current && b[7] === 1 ? " *" : ""),
            ...b.slice(1),
          ])}
        />
      ) : (
        <p>Current batters unavailable.</p>
      )}
      {current && i.stand != null && <p>Partnership · {i.stand} runs</p>}
      <h3>
        {current && bowlers.length ? "Current bowlers" : "Leading bowlers"}
      </h3>
      {bowl.length ? (
        <Stats
          labels={["Bowler", "O", "M", "R", "W", "Econ"]}
          rows={bowl.map((b) => [
            b[0] + (current && b[6] === 1 ? " *" : ""),
            ...b.slice(1),
          ])}
        />
      ) : (
        <p>Bowling figures unavailable.</p>
      )}
      {last && (
        <p>
          <strong>Last wicket</strong> · {last[0]} at {last[1]}/{last[2]} (
          {last[3]} ov)
        </p>
      )}
      {!!dnb.length && (
        <>
          <h3>{current ? "Yet to bat" : "Did not bat"}</h3>
          <div className="waiting">
            {dnb.map((n) => (
              <span key={n}>{n}</span>
            ))}
          </div>
        </>
      )}
      <h3>Latest deliveries</h3>
      <BallFeed balls={recent.slice(0, 6)} />
    </>
  );
}
function Stats({ labels, rows, bat = false }) {
  const pictures = React.useContext(Pictures);
  return (
    <table>
      <thead>
        <tr>
          {labels.map((label) => (
            <th key={label}>{label}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, n) => (
          <tr key={n}>
            {labels.map((label, k) => (
              <td key={label}>
                {k === 0 &&
                  pictures[row[k]?.toString().replace(/ \*$/, "")] && (
                    <Photo
                      player
                      name={row[k]}
                      path={pictures[row[k].replace(/ \*$/, "")]}
                    />
                  )}
                {bat && k === 0 && row[k] ? (
                  <Player row={row} photo={pictures[row[k]]} />
                ) : (
                  (row[k] ?? "–")
                )}
                {bat && k === 0 && <small>{row[6]}</small>}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function LivePanels({ card, path, i, recent }) {
  return (
    <div className="arena">
      <div>
        <section id="real-ask" tabIndex={-1}>
          <h2>Ask the match</h2>
          <FanPanel tab="Ask the match" {...{ card, path, i }} />
        </section>
        <section>
          <h2>Ball by ball</h2>
          <div className="scroll" tabIndex={0} aria-label="Deliveries">
            <BallFeed balls={recent} />
          </div>
        </section>
      </div>
      <div>
        <section id="real-picks" tabIndex={-1}>
          <h2>Predictions</h2>
          <FanPanel tab="Predictions" {...{ card, path, i }} />
        </section>
        <section>
          <h2>Fan chat</h2>
          <FanPanel tab="Fan chat" {...{ card, path, i }} />
        </section>
      </div>
    </div>
  );
}
function Scorecard({
  match: fixture,
  history,
  close,
  onFinish,
  stream,
  inline = false,
}) {
  const [fast, receive] = useState(null);
  useEffect(() => {
    if (
      inline &&
      !fixture.finished &&
      fixture.start &&
      fixture.source === "CricketData" &&
      /^(T20|ODI|T10|LIST A)$/i.test(fixture.format)
    )
      return watch(fixture, receive);
  }, [
    inline,
    fixture.id,
    fixture.finished,
    fixture.start,
    fixture.source,
    fixture.format,
  ]);
  const m = React.useMemo(() => combine(fixture, fast), [fixture, fast]);
  const Sheet = inline ? "section" : "dialog";
  const dialog = React.useRef(null);
  const archive = m.source === "Cricsheet";
  const provider = archive || m.source === "CricketData";
  const path = provider ? "cricketdata/" + m.id : m.card;
  const [detail, set] = useState(null),
    [failed, error] = useState(false),
    [loading, busy] = useState(true),
    [retry, refresh] = useState(0);
  const [index, select] = useState(null),
    [tab, show] = useState(
      inline ? "Stadium" : m.finished || history ? "Scorecard" : "Live",
    );
  useEffect(() => {
    if (!inline) dialog.current.showModal();
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    let timer;
    async function update() {
      busy(true);
      try {
        const options = { signal: controller.signal };
        let response = await fetch(
          finals.some((game) => game.id === m.id)
            ? "/cards/" + m.id + ".json"
            : provider
              ? (archive ? "/ipl/" : "/cards/") + m.id + ".json"
              : "/api/cricket/card/" + m.card,
          options,
        );
        if (
          provider &&
          !archive &&
          (!response.ok ||
            !response.headers.get("content-type")?.includes("json"))
        )
          response = await fetch(
            (import.meta.env.VITE_API_ORIGIN || "") + "/api/scores/" + m.id,
            options,
          );
        if (!response.ok) throw Error();
        const result = await response.json();
        if (provider && result.fixture !== m.id) throw Error("Wrong fixture");
        if (controller.signal.aborted) return;
        try {
          localStorage.setItem("lastCard", JSON.stringify({ path, result }));
        } catch {}
        set(result);
        if (result.finished && !m.finished)
          onFinish((old) => ({
            ...old,
            [m.id]: result.status || "Match over",
          }));
        error(false);
        if (!result.finished && !history && !m.finished)
          timer = setTimeout(update, 31000);
      } catch {
        if (!controller.signal.aborted) {
          const stored = read("lastCard", null);
          if (stored?.path === path) set((old) => old || stored.result);
          error(true);
          if (!provider || (!m.finished && !history))
            timer = setTimeout(update, provider ? 300000 : 31000);
        }
      } finally {
        if (!controller.signal.aborted) busy(false);
      }
    }
    update();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [path, m.finished, retry, history]);
  const samples = React.useRef(new Map());
  const card = React.useMemo(() => {
    if (!provider || archive || detail?.finished) return detail;
    const latest = (m.innings || []).map((x) => {
      const k = x.team + "/" + x.number,
        rows = samples.current.get(k) || [],
        last = rows.at(-1);
      if (
        !last ||
        last.score !== x.runs ||
        last.wickets !== x.wickets ||
        last.legal !== x.balls
      ) {
        rows.push({
          score: x.runs,
          wickets: x.wickets,
          over: x.overs,
          legal: x.balls,
          runs: last ? Math.max(0, x.runs - last.score) : 0,
          wicket: last && x.wickets > last.wickets,
        });
        samples.current.set(k, rows);
      }
      const exact = detail?.innings.find(
        (v) =>
          v.team === x.team &&
          v.runs === x.runs &&
          v.balls === x.balls &&
          v.wickets === x.wickets,
      );
      return {
        ...(exact || x),
        ...(m.fastBalls && x.bat?.length ? { bat: x.bat } : {}),
        samples: x.samples?.length >= rows.length ? x.samples : rows.slice(),
      };
    });
    return {
      recent: [],
      squads: [],
      ...detail,
      ...(m.fastBalls ? { recent: m.fastBalls, scores: m.teams } : {}),
      source: m.fastBalls ? "ESPN" : m.source,
      finished: m.finished,
      status: m.status,
      checked: m.checked || detail?.checked || Date.now(),
      innings: latest.length ? latest : detail?.innings || [],
    };
  }, [m, detail]);
  const innings = card?.innings || [];
  const active = index ?? (history ? 0 : innings.length - 1);
  const i = innings[active];
  const dnb = i?.bat.filter((b) => b[6] === "DNB").map((b) => b[0]);
  const running = !m.finished && !card?.finished && !history;
  const current = running && active === innings.length - 1;
  const recent = card?.recent?.filter((b) => b.innings === i?.number) || [];
  const stage = inline && tab === "Stadium" && !!i;
  const navigation = card ? (
    <>
      {" "}
      <div className="innings">
        {innings.map((v, k) => (
          <button key={k} aria-pressed={active === k} onClick={() => select(k)}>
            {v.short || v.team} · {v.runs}/{v.wickets}
          </button>
        ))}
      </div>
      <div className="matchTabs">
        {[
          ...(inline
            ? ["Stadium", "Scorecard", "Overview"]
            : [running ? "Live" : "Overview", "Scorecard", "Stadium"]),
          "Commentary",
          "Overs",
          "Partnerships",
          "Graphs",
          "Squads",
          "Predictions",
          "Fan chat",
          "Ask the match",
        ].map((t) => (
          <button
            key={t}
            aria-pressed={tab === t || (tab === "Live" && t === "Overview")}
            onClick={() => show(t)}
          >
            {t}
          </button>
        ))}
      </div>
    </>
  ) : null;
  return (
    <Sheet
      className={"scoreSheet" + (stage ? " stadiumSheet" : "")}
      ref={dialog}
      onClose={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      aria-labelledby="matchTitle"
    >
      {!stage && (
        <div className="sheetHead row">
          <div>
            <small>
              {m.series}
              {m.series?.endsWith(m.title) ? "" : " · " + m.title}
            </small>
            <h2 id="matchTitle">{m.teams.map((t) => t.name).join(" vs ")}</h2>
          </div>
          <div className="grow" />
          <button
            aria-label="Refresh scorecard"
            disabled={loading}
            onClick={() => refresh(retry + 1)}
          >
            <RefreshCw />
          </button>
          {!inline && (
            <button
              aria-label="Close scorecard"
              onClick={() => dialog.current.close()}
            >
              <X />
            </button>
          )}
        </div>
      )}
      <Pictures.Provider
        value={Object.fromEntries(
          (card?.squads || []).flatMap((s) =>
            s.players.map(([name, role, path]) => [name, path]),
          ),
        )}
      >
        <div className="sheetBody">
          {!(inline && tab === "Stadium" && i) && (
            <>
              <small>
                {m.venue || "Venue unavailable"} · {dateLabel(m.date)}
              </small>
              <div className="summary" aria-live="polite">
                {(card?.scores?.some((t) => t.score)
                  ? card.scores
                  : m.teams
                ).map((t) => (
                  <div key={t.name}>
                    <small>{t.short || t.name}</small>
                    <Photo
                      path={m.teams.find((v) => v.name === t.name)?.logo}
                      name={t.name}
                    />
                    <strong>{t.score || "–"}</strong>
                    <small>{t.detail}</small>
                  </div>
                ))}
              </div>
              <h3>
                {m.finished || card?.finished
                  ? "Match over"
                  : card?.status || m.status}
              </h3>
              {(m.finished || card?.finished) &&
                !/^match over$/i.test(m.finished ? m.status : card.status) && (
                  <p>{m.finished ? m.status : card.status}</p>
                )}
              <p>
                {card?.toss && "Toss won by " + card.toss}
                {card?.player && " · Player of the match: " + card.player}
              </p>
            </>
          )}
          {!stage && card?.checked && (
            <small>
              {card.source && card.source + " · "}Checked{" "}
              {new Date(card.checked).toLocaleString("en-IN")}
              {!history && !m.finished && !card.finished
                ? m.fastBalls
                  ? ""
                  : provider
                    ? " · Delayed feed"
                    : " · Updates every 31s"
                : ""}
            </small>
          )}
          {!stage && failed && !i?.bat?.length && (
            <p role="alert">
              {provider
                ? "Player figures are unavailable for this match. Use Refresh scorecard to try again."
                : "Detailed scores unavailable. Retrying automatically."}
            </p>
          )}
          {!card && loading && (
            <div
              role="status"
              aria-label="Loading innings"
              className="shimmer"
            />
          )}
          {card && !innings.length && (
            <p>Innings details have not been published yet.</p>
          )}
          {!stage && navigation}
          {card && (
            <>
              {["Fan chat", "Ask the match", "Predictions"].includes(tab) ? (
                <FanPanel
                  key={tab + active}
                  path={path}
                  card={card}
                  tab={tab}
                  i={i}
                />
              ) : tab === "Stadium" && i ? (
                <Ground
                  key={i.team + i.number}
                  ask={() => show("Ask the match")}
                  {...{ m, i, card, stream, path, inline }}
                  navigation={
                    stage ? (
                      <>
                        {navigation}
                        <div className="feedStamp">
                          <small>
                            {m.series} · {card.source || "Live scores"} ·
                            Checked{" "}
                            {new Date(card.checked).toLocaleTimeString("en-IN")}
                          </small>
                          <button
                            aria-label="Refresh scorecard"
                            disabled={loading}
                            onClick={() => refresh(retry + 1)}
                          >
                            <RefreshCw size={16} />
                          </button>
                        </div>
                      </>
                    ) : null
                  }
                >
                  {inline && <LivePanels {...{ i, card, path, recent }} />}
                </Ground>
              ) : tab === "Squads" ? (
                <Squads card={card} />
              ) : inline && !i && tab === "Stadium" ? (
                <div className="demo realArena">
                  <LivePanels {...{ i, card, path, recent }} />
                </div>
              ) : !i && !["Live", "Overview"].includes(tab) ? (
                <p>{tab} will appear once the provider reports innings data.</p>
              ) : !i ? (
                <Squads card={card} />
              ) : tab === "Live" || tab === "Overview" ? (
                <Overview
                  i={i}
                  card={card}
                  dnb={dnb}
                  recent={recent}
                  current={current}
                />
              ) : tab === "Graphs" ? (
                <Graph i={i} />
              ) : tab === "Commentary" ? (
                <BallFeed balls={recent} />
              ) : (
                <>
                  <h3>
                    {i.team} · {i.overs} ov{" "}
                    {i.target > 0 && " · Target " + i.target}
                  </h3>
                  {tab === "Scorecard" ? (
                    <>
                      {i.bat.length ? (
                        <Stats
                          labels={["Batting", "R", "B", "4s", "6s", "SR"]}
                          rows={i.bat.filter((b) => b[6] !== "DNB")}
                          bat
                        />
                      ) : (
                        <p>Batting figures unavailable.</p>
                      )}
                      <p>
                        Extras <b>{i.extras ?? "–"}</b>
                        {i.byes != null && (
                          <>
                            {" "}
                            · b {i.byes} · lb {i.legbyes} · wd {i.wides} · nb{" "}
                            {i.noballs} · p {i.penalties}
                          </>
                        )}
                      </p>
                      {!!dnb.length && (
                        <p>
                          {current ? "Yet to bat" : "Did not bat"} ·{" "}
                          {dnb.join(", ")}
                        </p>
                      )}
                      {i.bowl.length ? (
                        <Stats
                          labels={["Bowling", "O", "M", "R", "W", "Econ"]}
                          rows={i.bowl}
                        />
                      ) : (
                        <p>Bowling figures unavailable.</p>
                      )}
                      {!!i.falls.length && (
                        <Stats
                          labels={["Fall of wickets", "Runs", "Wkt", "Ov"]}
                          rows={i.falls}
                        />
                      )}
                    </>
                  ) : tab === "Partnerships" ? (
                    i.partnerships.length ? (
                      <Stats
                        labels={["Batter", "Partner", "R", "B"]}
                        rows={i.partnerships}
                      />
                    ) : (
                      <p>Partnerships unavailable.</p>
                    )
                  ) : i.oversLog.length ? (
                    <Stats
                      labels={["Over", "Runs", "Wkts", "Score"]}
                      rows={i.oversLog
                        .slice()
                        .reverse()
                        .map(([o, r, w, total, lost]) => [
                          o,
                          r,
                          w,
                          total + "/" + lost,
                        ])}
                    />
                  ) : (
                    <p>Over breakdown unavailable.</p>
                  )}
                </>
              )}
            </>
          )}
          <Media match={m} />
        </div>
      </Pictures.Provider>
    </Sheet>
  );
}
