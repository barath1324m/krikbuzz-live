import React, { useState, useEffect, useRef } from "react";
import { Download, Clock, CalendarPlus } from "lucide-react";
import { call } from "./MatchRoom.jsx";
import { MatchDay, Fan } from "./Fan.jsx";
import Moment from "./Moment.jsx";
import { Photo } from "./Home.jsx";
import { cheer } from "./Stadium.jsx";

const india = { timeZone: "Asia/Kolkata" };
const istDay = new Intl.DateTimeFormat("sv-SE", india);
export function dateIST(m) {
  return m.start ? istDay.format(new Date(m.start)) : m.date;
}
export function upcoming(m, now) {
  return (
    m.scheduled &&
    (m.start
      ? Date.parse(m.start) > now
      : m.date >= istDay.format(new Date(now)))
  );
}
export function mergeFixtures(feed, backup) {
  const key = (m, field) =>
    dateIST(m) +
    ":" +
    m.teams
      .map((t) => (t[field] || t.name).toLowerCase().replace(/[^a-z0-9]/g, ""))
      .sort()
      .join("|");
  const meta = new Map(backup.map((m) => [key(m, "name"), m]));
  const names = new Set(feed.map((m) => key(m, "name"))),
    codes = new Set(feed.map((m) => key(m, "short")));
  return [
    ...feed.map((m) => {
      const extra = meta.get(key(m, "name"));
      return extra
        ? { ...m, venue: m.venue || extra.venue, title: extra.title }
        : m;
    }),
    ...backup.filter(
      (m) => !names.has(key(m, "name")) && !codes.has(key(m, "short")),
    ),
  ];
}
function download(url, name) {
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
}
function saveDate(m) {
  const stamp = (d) =>
    new Date(d).toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const escape = (s) => s.replace(/([,;\\])/g, "\\$1").replace(/[\r\n]/g, " ");
  const text = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Krikbuzz//Fixtures//EN",
    "BEGIN:VEVENT",
    "UID:" + m.id + "@krikbuzz",
    "DTSTAMP:" + stamp(Date.now()),
    "DTSTART:" + stamp(m.start),
    "SUMMARY:" + escape(m.teams.map((t) => t.name).join(" vs ")),
    "LOCATION:" + escape(m.venue || ""),
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
  download(
    "data:text/calendar;charset=utf-8," + encodeURIComponent(text),
    "cricket.ics",
  );
}
export function Start({ m, now }) {
  const minutes = Math.ceil((Date.parse(m.start) - now) / 60000);
  return (
    <div className="startLine">
      <Clock size={16} />
      {m.start
        ? new Date(m.start).toLocaleString("en-IN", {
            ...india,
            weekday: "short",
            day: "numeric",
            month: "short",
            year: "numeric",
            hour: "numeric",
            minute: "2-digit",
          }) + " IST"
        : m.date + " · Time TBC"}
      {minutes > 0 && minutes <= 1440 && (
        <strong>
          Starts in {Math.floor(minutes / 60)}h {minutes % 60}m
        </strong>
      )}
      {m.start && (
        <button onClick={() => saveDate(m)}>
          <CalendarPlus />
          Add to calendar
        </button>
      )}
      <small>
        {m.source}
        {m.source === "ESPNcricinfo" ? " · Schedule snapshot, 22 Dec 2026" : ""}
      </small>
    </div>
  );
}
export function useStream(active, receive) {
  const [status, set] = useState("Polling"),
    [epoch, reset] = useState(0),
    [pause, hold] = useState(false);
  const cb = useRef();
  cb.current = receive;
  useEffect(() => {
    if (!active) return;
    if (pause) {
      set("Paused");
      const t = setTimeout(() => hold(false), 7000);
      return () => clearTimeout(t);
    }
    let stop = false,
      ws,
      timer;
    function connect() {
      const url = new URL(
        "/ws/scores",
        import.meta.env.VITE_API_ORIGIN || location.origin,
      );
      url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
      ws = new WebSocket(url);
      ws.onopen = () => {
        set("Connected");
        reset((n) => n + 1);
      };
      ws.onmessage = (e) => {
        if (!stop) cb.current(JSON.parse(e.data));
      };
      ws.onclose = () => {
        if (!stop) {
          set("Polling");
          timer = setTimeout(connect, 12000);
        }
      };
    }
    connect();
    return () => {
      stop = true;
      clearTimeout(timer);
      ws?.close();
    };
  }, [active, pause]);
  return { status, epoch, pause, disconnect: () => hold(true) };
}
const translations = {
  en: ["English", "runs", "wickets", "overs"],
  ta: ["தமிழ்", "ரன்கள்", "விக்கெட்டுகள்", "ஓவர்கள்"],
  hi: ["हिन्दी", "रन", "विकेट", "ओवर"],
  te: ["తెలుగు", "పరుగులు", "వికెట్లు", "ఓవర్లు"],
  kn: ["ಕನ್ನಡ", "ರನ್", "ವಿಕೆಟ್", "ಓವರ್"],
};
function saveCard(m, i, b) {
  const c = document.createElement("canvas");
  c.width = 1080;
  c.height = 600;
  const g = c.getContext("2d"),
    grad = g.createLinearGradient(0, 0, 1080, 600);
  grad.addColorStop(0, "#061528");
  grad.addColorStop(1, "#166556");
  g.fillStyle = grad;
  g.fillRect(0, 0, 1080, 600);
  [
    m.series,
    m.teams.map((t) => t.name).join(" vs "),
    i.team + "   " + b.score + "/" + b.wickets + "  (" + b.over + " ov)",
    m.status,
    "KRIKBUZZ    /    " + m.date + "    /    " + m.source,
  ].forEach((s, j) => {
    g.fillStyle = j === 2 ? "#9dffcc" : "white";
    g.font = "bold " + [36, 43, 74, 36, 30][j] + "px system-ui";
    g.fillText(s || "", 54, [85, 185, 330, 440, 545][j], 970);
  });
  download(c.toDataURL(), "krikbuzz-" + m.id + ".png");
}
function estimate(b, i) {
  if (!i.target || !i.limit || b.legal == null || i.limit > 300) return null;
  const left = i.limit - b.legal,
    need = i.target - b.score;
  if (need <= 0) return 100;
  if (left <= 0 || b.wickets >= 10) return need === 1 ? 50 : 0;
  const rate = (b.score + (30 * i.target) / i.limit) / (b.legal + 30);
  const projected = rate * Math.min(left, ((10 - b.wickets) * i.limit) / 5);
  return Math.max(
    1,
    Math.min(
      99,
      Math.round(
        100 / (1 + Math.exp((need - projected) / (2 * Math.sqrt(left)))),
      ),
    ),
  );
}
export function Ground({
  m,
  i,
  card,
  stream,
  path,
  ask,
  inline = false,
  navigation,
  children,
}) {
  const { prefs } = React.useContext(Fan);
  const [lang, language] = useState(prefs.lang),
    [voice, speak] = useState(false),
    [sound, audio] = useState(false),
    [buzz, vibrate] = useState(false),
    [alert, notify] = useState(false),
    [motion, animate] = useState(
      !matchMedia("(prefers-reduced-motion: reduce)").matches,
    );
  const [at, seek] = useState(null),
    [play, run] = useState(false),
    [left, L] = useState(0),
    [right, R] = useState(1),
    [message, warn] = useState(""),
    [flash, show] = useState(""),
    [highlight, turn] = useState(null);
  const ctx = useRef(),
    last = useRef(null);
  const reported = card.recent.filter(
    (x) => x.innings === i.number && x.runs != null,
  );
  const deliveries = card.recent
    .filter((x) => x.innings === i.number && x.score != null)
    .map((x) =>
      x.legal == null
        ? x
        : {
            ...x,
            over: Math.floor(x.legal / i.perOver) + "." + (x.legal % i.perOver),
          },
    )
    .reverse();
  const overs = i.oversLog.map(
    ([over, runs, lost, score, wickets, complete]) => ({
      over: complete ? over : i.overs,
      runs,
      wicket: lost > 0,
      score,
      wickets,
      legal: complete ? over * i.perOver : i.balls,
    }),
  );
  const rows = deliveries.length
    ? deliveries
    : overs.length
      ? overs
      : i.samples?.length
        ? i.samples
        : [
            {
              over: i.overs,
              score: i.runs,
              wickets: i.wickets,
              legal: i.balls,
            },
          ];
  const n = Math.min(at ?? rows.length - 1, rows.length - 1),
    b = rows[n],
    chance = estimate(b, i),
    t = translations[lang];
  const line =
    i.team +
    " · " +
    b.score +
    " " +
    t[1] +
    ", " +
    b.wickets +
    " " +
    t[2] +
    " · " +
    b.over +
    " " +
    t[3];
  const players = i.bat.filter((p) => p[1] != null);
  const pair =
    at == null &&
    !card.finished &&
    !m.finished &&
    (i.current ?? i.number === card.innings.at(-1)?.number)
      ? players
          .filter(
            (p) => !p[8] && (p[7] || /^not\s*out$/i.test(p[6]?.trim?.() || "")),
          )
          .sort((a, b) => (a[7] || 3) - (b[7] || 3))
          .slice(0, 2)
      : [];
  const peak = overs.slice().sort((a, b) => b.runs - a.runs)[0];
  const team = m.teams.find((t) => t.name === i.team);
  const rival = m.teams.find((t) => t.name !== i.team);
  const per = i.perOver || 6;
  const remaining =
    i.limit > 0 && b.legal != null ? Math.max(0, i.limit - b.legal) : null;
  const needed = Math.max(0, (i.target || 0) - b.score);
  const rate = b.legal ? ((b.score * per) / b.legal).toFixed(2) : "–";
  const live = card.innings.at(-1);
  function jump(id) {
    run(false);
    seek(null);
    requestAnimationFrame(() => {
      const panel = document.getElementById(id);
      panel?.scrollIntoView({ block: "start" });
      panel?.focus({ preventScroll: true });
    });
  }
  useEffect(() => {
    if (!play) return;
    if (n >= rows.length - 1) {
      run(false);
      return;
    }
    const timer = setTimeout(() => seek(n + 1), 1200);
    return () => clearTimeout(timer);
  }, [play, n, rows.length]);
  useEffect(
    () => () => {
      ctx.current?.close();
      if (window.speechSynthesis) speechSynthesis.cancel();
    },
    [],
  );
  useEffect(() => {
    if (!card.finished || !overs.length) return;
    let active = true;
    call("/api/cricket/fans/" + path + "/turn?innings=" + i.number)
      .then((r) => {
        if (active) turn(r);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [path, i.number, card.finished]);
  function read() {
    if (!window.speechSynthesis) return;
    const voice = speechSynthesis
      .getVoices()
      .find((v) => v.lang.toLowerCase().startsWith(lang));
    if (!voice && lang !== "en") {
      warn("No matching voice installed on this device.");
      return;
    }
    const phrase = new SpeechSynthesisUtterance(line);
    phrase.lang = lang + "-IN";
    if (voice) phrase.voice = voice;
    speechSynthesis.cancel();
    speechSynthesis.speak(phrase);
  }
  useEffect(() => {
    const old = last.current;
    last.current = b;
    show("");
    if (!old || (at != null && !play)) return;
    const wicket = b.wickets > old.wickets;
    const hat =
      deliveries.length &&
      b.wicket &&
      deliveries
        .slice(0, n + 1)
        .filter((x) => x.bowler === b.bowler)
        .slice(-3)
        .filter((x) => x.wicket).length === 3;
    const event =
      i.target && b.score >= i.target && old.score < i.target
        ? "🏆 Target reached"
        : b.milestone
          ? b.batter + " · " + b.milestone
          : hat
            ? "HAT-TRICK"
            : wicket
              ? "WICKET"
              : b.boundary === 6
                ? "SIX"
                : b.boundary === 4
                  ? "FOUR"
                  : b.score > old.score
                    ? "+" + (b.score - old.score) + " runs"
                    : "";
    if (event) {
      show(event);
      if (sound) cheer(ctx.current);
      if (buzz) navigator.vibrate?.(80);
    }
    if (voice) read();
    if (wicket && alert && at == null)
      navigator.serviceWorker.ready.then((r) =>
        r.showNotification("Wicket · " + i.team, { body: line }),
      );
    const timer = setTimeout(() => show(""), at != null ? 1100 : 1850);
    return () => clearTimeout(timer);
  }, [b.score, b.wickets, b.over, n]);
  return (
    <div className={"demo ground" + (inline ? " realArena" : "")}>
      <MatchDay
        game={m}
        text={m.series + " · " + line}
        onAsk={inline ? () => jump("real-ask") : ask}
        extra={
          inline ? (
            <button onClick={() => jump("real-picks")}>Predict</button>
          ) : null
        }
      />
      {inline && (
        <div className="mini">
          <i />
          {card.finished ? "Final" : stream.status} ·{" "}
          {live.short ||
            m.teams.find((t) => t.name === live.team)?.short ||
            live.team}{" "}
          {live.runs}/{live.wickets} ({live.overs})
          <em>
            RR{" "}
            {live.balls
              ? ((live.runs * (live.perOver || 6)) / live.balls).toFixed(2)
              : "–"}
          </em>
        </div>
      )}
      <div
        className={
          "pitch " +
          (inline && i.target ? "gold " : "") +
          (motion ? "motion" : "")
        }
      >
        <div className="between">
          {inline ? (
            <div>
              <div className="eyebrow">
                {m.format}　/　{at != null ? "REPLAY" : "INNINGS " + i.number}
              </div>
              <h1 className="matchNames" id="matchTitle">
                <Photo name={m.teams[0].name} path={m.teams[0].logo} />
                {m.teams.map((t) => t.name).join(" vs ")}
                <Photo name={m.teams[1].name} path={m.teams[1].logo} />
              </h1>
            </div>
          ) : (
            <div className="badgeLine">
              <Photo
                name={i.team}
                path={m.teams.find((t) => t.name === i.team)?.logo}
              />
              <div className="eyebrow">
                {at != null ? "REPLAY" : card.finished ? "FINAL" : "LATEST"}
                　/　
                {i.team}
              </div>
            </div>
          )}
          <button
            aria-label="Download score image"
            onClick={() => saveCard(m, i, b)}
          >
            <Download />
          </button>
        </div>
        {inline ? (
          <>
            <div className="between">
              <h2 aria-live="polite" key={"total" + n}>
                {team?.short || i.short || i.team} {b.score}/{b.wickets}{" "}
                <small>({b.over} ov)</small>
              </h2>
              <b>
                {rival?.short || rival?.name} {rival?.score || "Yet to bat"}
              </b>
            </div>
            <div
              className={
                remaining != null && remaining <= per && i.target
                  ? "pressure"
                  : "chase"
              }
            >
              {card.finished && at == null
                ? m.status
                : i.target
                  ? needed === 0
                    ? "Target reached"
                    : needed +
                      " needed" +
                      (remaining != null ? " from " + remaining + " balls" : "")
                  : i.number === 1
                    ? "Setting the target"
                    : m.status}
            </div>
            <p>
              Run rate {rate}
              {i.target > 0 ? " · Target " + i.target : ""}
              {remaining > 0 && needed > 0
                ? " · Required " + ((needed * per) / remaining).toFixed(2)
                : ""}
              {b.legal != null ? " · Legal balls " + b.legal : ""}
            </p>
            {chance != null ? (
              <>
                <div className="between">
                  <strong>
                    {team?.short || i.team} {chance}%
                  </strong>
                  <small>WIN ESTIMATE</small>
                  <b>
                    {rival?.short || rival?.name} {100 - chance}%
                  </b>
                </div>
                <div className="meter">
                  <div style={{ width: chance + "%" }} />
                </div>
              </>
            ) : remaining != null && i.limit > 0 ? (
              <>
                <div className="between">
                  <strong>{remaining} balls left</strong>
                  <small>INNINGS PROGRESS</small>
                </div>
                <div className="meter">
                  <div
                    style={{ width: 100 * (1 - remaining / i.limit) + "%" }}
                  />
                </div>
              </>
            ) : null}
            {deliveries.length > 0 && (
              <div className="between">
                <div className="dots">
                  {rows.slice(Math.max(0, n - 5), n + 1).map((x) => (
                    <b key={x.id} data-run={x.wicket ? "W" : x.runs}>
                      {x.wicket
                        ? "W"
                        : x.extra === "wide"
                          ? "Wd"
                          : x.extra === "no ball"
                            ? "Nb"
                            : x.runs}
                    </b>
                  ))}
                </div>
                <small>LAST SIX</small>
              </div>
            )}
          </>
        ) : (
          <>
            <h2 key={n}>
              {b.score}/{b.wickets} <small>({b.over} ov)</small>
            </h2>
            {b.legal > 0 && (
              <small>
                Run rate {((b.score * (i.perOver || 6)) / b.legal).toFixed(2)}
              </small>
            )}
          </>
        )}
        {pair.length > 0 && (
          <div
            className="pair"
            aria-live="polite"
            aria-label="Batters at the crease"
          >
            {pair.map(([name, runs, faced, , , , , strike]) => (
              <div key={name}>
                {name}
                {strike === 1 ? "*" : ""}{" "}
                <strong>
                  {runs} ({faced ?? "–"})
                </strong>
                {faced != null && runs >= 30 && runs >= 1.5 * faced
                  ? " 🔥"
                  : ""}
              </div>
            ))}
          </div>
        )}
        {!inline && <p lang={lang}>{line}</p>}
        {b.batter && (
          <p className="ticker">
            {b.bowler} → {b.batter} ·{" "}
            {b.wicket ? "Wicket" : b.runs === 1 ? "1 run" : b.runs + " runs"}{" "}
            {b.extra}
          </p>
        )}
        {inline && !b.batter && (
          <p className="ticker" lang={lang}>
            {line}
          </p>
        )}
        {!inline && chance != null && (
          <>
            <div className="between">
              <strong>Chase estimate {chance}%</strong>
              <small>TARGET {i.target}</small>
            </div>
            <div className="meter">
              <div style={{ width: chance + "%" }} />
            </div>
            <small>
              Approximation from scoring pace, wickets and balls remaining.
            </small>
          </>
        )}
        {!deliveries.length && at == null && reported.length > 0 && (
          <>
            <small>Last reported deliveries · through {reported[0].over}</small>
            <div className="dots" aria-live="polite">
              {reported
                .slice(0, 6)
                .reverse()
                .map((x) => (
                  <b
                    key={x.id}
                    data-run={x.wicket ? "W" : x.runs}
                    title={x.bowler + " to " + x.batter}
                  >
                    {x.wicket
                      ? "W"
                      : x.extra === "wide"
                        ? "Wd"
                        : x.extra === "no ball"
                          ? "Nb"
                          : x.runs}
                  </b>
                ))}
            </div>
          </>
        )}
        {!reported.length &&
          !card.finished &&
          at == null &&
          i.samples?.length > 0 && (
            <div className="scoreUpdates" aria-live="polite">
              <small>Score updates · individual balls unavailable</small>
              <div>
                {i.samples.slice(-4).map((x, k) => (
                  <span key={k}>
                    {x.score}/{x.wickets} <small>{x.over} ov</small>
                  </span>
                ))}
              </div>
            </div>
          )}
        {!inline && deliveries.length > 0 && (
          <div className="dots">
            {deliveries.slice(Math.max(0, n - 5), n + 1).map((x) => (
              <b key={x.id} data-run={x.wicket ? "W" : x.runs}>
                {x.wicket ? "W" : x.runs}
              </b>
            ))}
          </div>
        )}
        {inline &&
          at == null &&
          !card.finished &&
          i === live &&
          b.legal != null && (
            <div className="pickClock">
              {b.legal % per === 0
                ? "Over complete"
                : per - (b.legal % per) + " legal balls to over end"}
            </div>
          )}
        <Moment key={"effect" + n} label={flash} ball={b} fast={at != null} />
      </div>
      <div className="controls">
        <select
          aria-label="Score language"
          value={lang}
          onChange={(e) => {
            language(e.target.value);
            warn("");
          }}
        >
          {Object.entries(translations).map(([k, v]) => (
            <option key={k} value={k}>
              {v[0]}
            </option>
          ))}
        </select>
        {inline && (
          <button
            onClick={() => {
              run(false);
              seek(at == null ? Math.max(0, rows.length - 7) : null);
            }}
            disabled={rows.length < 2}
          >
            {at == null ? "Replay" : "Return live"}
          </button>
        )}
        <button
          disabled={!window.speechSynthesis}
          aria-pressed={voice}
          onClick={() => {
            if (!voice) read();
            else speechSynthesis.cancel();
            speak(!voice);
          }}
        >
          Listen
        </button>
        {!card.finished && prefs.notifications && (
          <button
            aria-pressed={alert}
            onClick={async () => {
              if (alert) return notify(false);
              if (
                window.Notification &&
                navigator.serviceWorker &&
                (await Notification.requestPermission()) === "granted"
              )
                notify(true);
              else
                warn(
                  "Allow notifications to get wicket alerts while watching.",
                );
            }}
          >
            Wicket alerts
          </button>
        )}
      </div>
      {message && <p role="status">{message}</p>}
      {navigation}
      {children && <div hidden={at != null}>{children}</div>}
      {rows.length > 1 ? (
        <>
          <h3>
            {deliveries.length
              ? "Ball"
              : overs.length
                ? "Over"
                : "Score snapshot"}{" "}
            replay
          </h3>
          <input
            type="range"
            aria-label="Replay position"
            min="0"
            max={rows.length - 1}
            value={n}
            onChange={(e) => {
              run(false);
              seek(+e.target.value);
            }}
          />
          <div className="controls">
            {inline && (
              <button
                disabled={n === 0}
                onClick={() => {
                  run(false);
                  seek(n - 1);
                }}
              >
                Previous
              </button>
            )}
            <button
              onClick={() => {
                if (n >= rows.length - 1) seek(0);
                run(!play);
              }}
            >
              {play ? "Pause" : "Play"}
            </button>
            {inline && (
              <button
                disabled={n >= rows.length - 1}
                onClick={() => {
                  run(false);
                  seek(n + 1);
                }}
              >
                Next
              </button>
            )}
            <button
              onClick={() => {
                run(false);
                seek(null);
              }}
            >
              Latest
            </button>{" "}
            {n + 1} / {rows.length}
          </div>
          {chance != null && (
            <>
              <h3>Chase probability trend</h3>
              <svg
                className="trend"
                viewBox="0 0 300 104"
                role="img"
                aria-label="Estimated chase probability by update"
              >
                <polyline
                  fill="none"
                  stroke="#8ef1c0"
                  strokeWidth="2"
                  points={rows
                    .slice(0, n + 1)
                    .map((x, k) => [
                      (k * 300) / (rows.length - 1),
                      102 - estimate(x, i),
                    ])
                    .join(" ")}
                />
              </svg>
            </>
          )}
          <h3>Momentum</h3>
          <div className="bars">
            {rows.slice(Math.max(0, n - 29), n + 1).map((x, k) => (
              <i
                key={k}
                title={x.over + " ov · " + x.score + "/" + x.wickets}
                style={{
                  height: Math.min(72, 5 + 3 * (x.runs || 0)),
                  background: x.wicket ? "#ff8096" : "#72edbf",
                }}
              />
            ))}
          </div>
          <small>
            Recent{" "}
            {deliveries.length
              ? "deliveries"
              : overs.length
                ? "overs"
                : "updates"}{" "}
            · red marks wickets
          </small>
        </>
      ) : (
        <p>Replay starts after two published updates.</p>
      )}
      {peak && (
        <p>
          Highest scoring over · {peak.over} ({peak.runs} runs)
        </p>
      )}
      {highlight?.text && (
        <p>
          <strong>{highlight.ai ? "AI turning point" : "Key over"}</strong> ·{" "}
          {highlight.text}
        </p>
      )}
      {players.length > 1 && (
        <>
          <h3>Compare batters</h3>
          <div className="pair">
            {[
              [left, L],
              [right, R],
            ].map(([idx, set], j) => {
              const p = players[idx] || players[0];
              return (
                <div key={j}>
                  <select
                    aria-label={"Player " + (j + 1)}
                    value={idx}
                    onChange={(e) => set(+e.target.value)}
                  >
                    {players.map((x, k) => (
                      <option key={k} value={k}>
                        {x[0]}
                      </option>
                    ))}
                  </select>
                  <p>
                    {p[1]} ({p[2]}) · SR {p[5] ?? "–"}
                  </p>
                  <small>
                    {p[3]} fours · {p[4]} sixes
                  </small>
                </div>
              );
            })}
          </div>
        </>
      )}
      <details className="explore">
        <summary>Stadium effects</summary>
        <div className="controls">
          <button aria-pressed={motion} onClick={() => animate(!motion)}>
            Motion
          </button>
          <button
            disabled={!window.AudioContext}
            aria-pressed={sound}
            onClick={() => {
              if (!sound) {
                ctx.current ??= new AudioContext();
                ctx.current.resume();
                cheer(ctx.current);
              }
              audio(!sound);
            }}
          >
            Crowd sound
          </button>
          <button
            disabled={!navigator.vibrate}
            aria-pressed={buzz}
            onClick={() => vibrate(!buzz)}
          >
            Vibration
          </button>
        </div>
        <p>Shot locations are unavailable for this match.</p>
      </details>
      {!card.finished && (
        <details className="explore">
          <summary>Feed reliability</summary>
          <p>
            {m.source === "CricketData" ? stream.status : "Polling"} · Last
            check {new Date(card.checked).toLocaleTimeString()} · Provider may
            be delayed.
          </p>
          {m.source === "CricketData" && (
            <button onClick={stream.disconnect} disabled={stream.pause}>
              Pause stream for 7 seconds
            </button>
          )}
        </details>
      )}
    </div>
  );
}
