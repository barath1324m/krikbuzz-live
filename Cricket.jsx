import React, { useState, useEffect } from "react";
import {
  Radio,
  CalendarDays,
  Search,
  ArrowUpRight,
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
function Card({ match: m, history }) {
  return (
    <section className="fixture panel">
      <div className="row meta">
        <b>{m.format}</b>
        <span>{history ? dateLabel(m.date) : "● LIVE"}</span>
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
      <p>{m.status || "Score pending"}</p>
      <a href={m.link} target="_blank" rel="noopener noreferrer">
        {history ? "Full scorecard" : "Match details"}{" "}
        <ArrowUpRight size={15} />
      </a>
    </section>
  );
}

export default function Cricket({ history }) {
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
    const cached = JSON.parse(localStorage.getItem("cricket:" + key) || "null");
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
            localStorage.setItem("cricket:" + key, JSON.stringify(payload));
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
  const matches = (data?.matches || [])
    .filter((m) => !history || (m.date && m.date <= (day || today())))
    .sort((a, b) => (history ? b.date.localeCompare(a.date) : 0));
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
          <h1>{history ? "Match results" : "Live cricket"}</h1>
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
              : "Scores unavailable. Please retry or visit ESPNcricinfo."}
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
            <Card key={m.id} match={m} history={history} />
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
        <p>
          Scores may be delayed.{" "}
          <a
            href={
              "https://www.espncricinfo.com/" +
              (history ? "live-cricket-match-results" : "live-cricket-score")
            }
          >
            View source ↗
          </a>
        </p>
      </main>
    </>
  );
}
import "./fixtures.css";
