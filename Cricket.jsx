import React, { useState, useEffect } from "react";
import {
  Radio,
  CalendarDays,
  Search,
  ChevronRight,
  X,
  RefreshCw,
  History,
  FlaskConical,
} from "lucide-react";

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
function Card({ match: m, history, open }) {
  return (
    <section className="fixture panel">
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
          {m.finished
            ? "MATCH OVER"
            : m.coverage === "unavailable"
              ? "NO LIVE COVERAGE"
              : "● LIVE"}
        </span>
        {history && dateLabel(m.date)}
        <div className="grow" />
        {m.title}
      </div>
      <h3>{m.series}</h3>
      <small>{m.venue}</small>
      {m.teams.map((t) => (
        <div className="row teamLine" key={t.name}>
          <b>{t.short || t.name.slice(0, 3)}</b>
          <strong>{t.name}</strong>
          <div className="grow" />
          <div>
            {t.score || "–"}
            {t.detail && <small>{t.detail}</small>}
          </div>
        </div>
      ))}
      <p>
        {m.finished && /^match over$/i.test(m.status)
          ? "Final score"
          : m.status || "Score pending"}
      </p>
      <button className="openCard" onClick={() => open(m)}>
        {m.finished ? "Full scorecard" : "Match details"}{" "}
        <ChevronRight size={15} />
      </button>
    </section>
  );
}

export default function Cricket({ history }) {
  const [selected, open] = useState(null);
  const [results, setResults] = useState([]);
  const [confirmed, confirm] = useState({});
  useEffect(() => {
    if (history) return;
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
  const key = history ? "history" + (day ? "?date=" + day : "") : "live";
  useEffect(() => {
    const controller = new AbortController();
    let timer;
    const cached = JSON.parse(
      localStorage.getItem("cricket3:" + key) || "null",
    );
    set(cached);
    error(false);
    async function update() {
      loading(true);
      try {
        const r = await fetch("/api/cricket/" + key, {
          signal: controller.signal,
        });
        if (!r.ok) throw Error();
        const payload = await r.json();
        if (controller.signal.aborted) return;
        set(payload);
        error(false);
        if (!day)
          try {
            localStorage.setItem("cricket3:" + key, JSON.stringify(payload));
          } catch {}
      } catch {
        if (!controller.signal.aborted) error(true);
      } finally {
        if (!controller.signal.aborted) {
          loading(false);
          if (!day) timer = setTimeout(update, history ? 180000 : 31000);
        }
      }
    }
    update();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [key, retry]);
  const byId = new Map((data?.matches || []).map((m) => [m.id, m]));
  for (const m of results) if (m.date === today()) byId.set(m.id, m);
  const matches = [...byId.values()]
    .map((m) =>
      confirmed[m.id] && !m.finished
        ? { ...m, finished: true, status: confirmed[m.id] }
        : m,
    )
    .filter((m) => !history || (m.date && m.date <= (day || today())))
    .sort((a, b) =>
      history
        ? b.date.localeCompare(a.date)
        : Number(a.finished) - Number(b.finished),
    );
  const rows = matches.filter(
    (m) =>
      (!format || m.format === format) &&
      [m.series, m.venue, m.title, ...m.teams.flatMap((t) => [t.name, t.short])]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase().trim()),
  );
  return (
    <>
      <header>
        <div className="wrap row">
          <strong className="brand">
            <img src="/ball.svg" alt="" />
            Krik<span>buzz</span>
          </strong>
          <div className="grow" />
          <a href="#demo">
            <FlaskConical size={16} />
            Demo match
          </a>
        </div>
      </header>
      <main className="wrap listing">
        <div className="row switches">
          <a href="#live" aria-current={!history ? "page" : undefined}>
            <Radio size={18} />
            Live scores
          </a>
          <a href="#history" aria-current={history ? "page" : undefined}>
            <History size={18} />
            Match history
          </a>
        </div>
        <div className="row">
          <h1>{history ? "Match results" : "Today’s cricket"}</h1>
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
          ESPNcricinfo{" "}
          {data &&
            " · Checked " + new Date(data.checked).toLocaleString("en-IN")}
          {!history && " · Refreshes every 31s"}
        </p>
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
              placeholder="Team, tournament or venue"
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
        {data && (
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
          <p className="empty">Loading {history ? "results" : "scores"}…</p>
        )}
        {data && !rows.length && (
          <p className="panel empty">
            {matches.length
              ? "No matches for those filters."
              : history
                ? "No results in this period."
                : "No matches live right now."}{" "}
            <a href="#history">{!history && "View recent results"}</a>
          </p>
        )}
        <div className="fixtures">
          {rows.map((m) => (
            <Card key={m.id} match={m} history={history} open={open} />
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
        <p>Scores may be delayed.</p>
        {selected && (
          <Scorecard
            match={matches.find((m) => m.id === selected.id) || selected}
            onFinish={confirm}
            history={history}
            close={() => open(null)}
          />
        )}
      </main>
    </>
  );
}
import "./fixtures.css";
function Stats({ labels, rows, bat = false }) {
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
                {row[k] ?? "–"}
                {bat && k === 0 && <small>{row[6]}</small>}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Scorecard({ match: m, history, close, onFinish }) {
  const dialog = React.useRef(null);
  const [card, set] = useState(null),
    [failed, error] = useState(false),
    [loading, busy] = useState(true),
    [retry, refresh] = useState(0);
  const [index, select] = useState(null),
    [tab, show] = useState("Scorecard");
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    let timer;
    async function update() {
      busy(true);
      try {
        const response = await fetch("/api/cricket/card/" + m.card, {
          signal: controller.signal,
        });
        if (!response.ok) throw Error();
        const result = await response.json();
        if (controller.signal.aborted) return;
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
          error(true);
          timer = setTimeout(update, 31000);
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
  }, [m.card, m.finished, retry, history]);
  const innings = card?.innings || [];
  const active = index ?? (history ? 0 : innings.length - 1);
  const i = innings[active];
  const dnb = i?.bat.filter((b) => b[6] === "DNB").map((b) => b[0]);
  return (
    <dialog
      className="scoreSheet"
      ref={dialog}
      onClose={close}
      aria-labelledby="matchTitle"
    >
      <div className="sheetHead row">
        <div>
          <small>
            {m.series} · {m.title}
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
        <button
          aria-label="Close scorecard"
          onClick={() => dialog.current.close()}
        >
          <X />
        </button>
      </div>
      <div className="sheetBody">
        <small>
          {m.venue} · {dateLabel(m.date)}
        </small>
        <div className="summary" aria-live="polite">
          {m.teams.map((t) => (
            <div key={t.name}>
              <small>{t.short || t.name}</small>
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
        {card && (
          <small>
            Checked {new Date(card.checked).toLocaleTimeString("en-IN")}
            {!history && !m.finished && !card.finished
              ? " · Updates every 31s"
              : ""}
          </small>
        )}
        {failed && (
          <p role="alert">
            Detailed scores unavailable. Retrying automatically.
          </p>
        )}
        {!card && loading && <p role="status">Loading innings…</p>}
        {card && !innings.length && (
          <p>Innings details have not been published yet.</p>
        )}
        <div className="innings">
          {innings.map((v, k) => (
            <button
              key={k}
              aria-pressed={active === k}
              onClick={() => select(k)}
            >
              {v.short || v.team} · {v.runs}/{v.wickets}
            </button>
          ))}
        </div>
        {i && (
          <>
            <h3>
              {i.team} · {i.overs} ov {i.target > 0 && " · Target " + i.target}
            </h3>
            <div className="tabs">
              {["Scorecard", "Partnerships", "Overs"].map((t) => (
                <button
                  key={t}
                  aria-pressed={tab === t}
                  onClick={() => show(t)}
                >
                  {t}
                </button>
              ))}
            </div>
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
                  Extras <b>{i.extras ?? "–"}</b> · b {i.byes} · lb {i.legbyes}{" "}
                  · wd {i.wides} · nb {i.noballs} · p {i.penalties}
                </p>
                {!!dnb.length && <p>Did not bat · {dnb.join(", ")}</p>}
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
      </div>
    </dialog>
  );
}
