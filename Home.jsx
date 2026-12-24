import React, { useState, useRef, useEffect } from "react";
import {
  Menu,
  X,
  House,
  UserRound,
  Radio,
  History,
  CalendarDays,
  Star,
  Clapperboard,
  ChevronLeft,
  ChevronRight,
  Play,
  ArrowRight,
  Pause,
  RotateCcw,
} from "lucide-react";
import { ThemeButton, Fan } from "./Fan.jsx";
import crests from "./crests.json";
import { Account } from "./MatchRoom.jsx";

export function read(key, initial) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? initial;
  } catch {
    return initial;
  }
}
const logoFiles = new Map(
  Object.entries({
    ...crests,
    India: "bcci.svg",
    "India Women": "bcci.svg",
    "Australia Women": crests.Australia,
    "Royal Challengers Bangalore": crests["Royal Challengers Bengaluru"],
  }).map(([k, v]) => [k.toLowerCase(), v]),
);
export function Photo({ path, name = "", player = false }) {
  const [failed, fail] = useState(false);
  const code = name.trim().toLowerCase();
  const file = !player && logoFiles.get(code);
  const mark = file && file.endsWith(".svg");
  useEffect(() => fail(false), [path, file]);
  const badge =
    !player &&
    typeof path === "string" &&
    path.startsWith("https://g.cricapi.com/");
  const valid =
    typeof path === "string" && path.startsWith("/lsci/db/PICTURES/");
  return (
    <span className={player ? "portrait" : "crest" + (mark ? " teamMark" : "")}>
      {(file || badge || valid) && !failed ? (
        <img
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          src={
            file
              ? "/crests/" + file
              : badge
                ? path
                : "https://img1.hscicdn.com/image/upload/f_auto,t_ds_square_w_160" +
                  path
          }
          onError={() => fail(true)}
        />
      ) : (
        <span>
          {name
            .split(" ")
            .map((n) => n[0])
            .slice(0, 3)
            .join("")
            .toUpperCase()}
        </span>
      )}
    </span>
  );
}
const nav = [
  ["home", "Home", House],
  ["live", "Live scores", Radio],
  ["schedule", "Schedule", CalendarDays],
  ["demo", "Live demo", Radio],
  ["history", "Match history", History],
  ["profile", "Profile", UserRound],
  ["saved", "Saved", Star],
  ["highlights", "Highlights", Clapperboard],
];
export function Header({ view }) {
  const menu = useRef();
  return (
    <header className="topbar">
      <div className="wrap row">
        <button
          className="hamburger"
          onClick={() => menu.current.showModal()}
          aria-label="Open menu"
        >
          <Menu />
        </button>
        <a href="#home" className="brand">
          <img src="/ball.svg" alt="" />
          Krik<span>buzz</span>
        </a>
        <div className="grow" />
        <div className="navlinks">
          {nav.map(([id, title]) => (
            <a
              key={id}
              href={"#" + id}
              aria-current={view === id ? "page" : undefined}
            >
              {title}
            </a>
          ))}
        </div>
        <div className="grow" />
        <ThemeButton />
        <Account />
      </div>
      <dialog
        className="drawer"
        ref={menu}
        aria-label="Main menu"
        onClick={(e) => {
          if (e.target === menu.current) menu.current.close();
        }}
      >
        <div>
          <div className="row">
            <strong>Krikbuzz Live</strong>
            <div className="grow" />
            <button
              aria-label="Close menu"
              onClick={() => menu.current.close()}
            >
              <X />
            </button>
          </div>
          {nav.map(([id, title, Icon]) => (
            <a
              key={id}
              href={"#" + id}
              onClick={() => menu.current.close()}
              aria-current={view === id ? "page" : undefined}
            >
              <Icon size={19} />
              {title}
            </a>
          ))}
          <p>Star a match to keep it in Saved on this device.</p>
        </div>
      </dialog>
    </header>
  );
}
export function Save({ match, saved, toggle }) {
  return (
    <button
      className="saveMatch"
      aria-label={
        (saved ? "Unsave " : "Save ") +
        match.teams.map((t) => t.name).join(" vs ")
      }
      aria-pressed={saved}
      onClick={() => toggle(match)}
    >
      <Star fill={saved ? "currentColor" : "none"} />
    </button>
  );
}
export function Featured({ matches, open, saved, toggle, busy }) {
  const touch = useRef(),
    { prefs } = React.useContext(Fan);
  const [pos, move] = useState(0),
    [card, set] = useState(null);
  const picks = matches
    .filter(
      (m) => !m.scheduled && (m.teams.some((t) => t.score) || !m.finished),
    )
    .sort(
      (a, b) =>
        Number(a.finished) - Number(b.finished) ||
        Number(b.teams.some((t) => t.short === prefs.club)) -
          Number(a.teams.some((t) => t.short === prefs.club)),
    )
    .slice(0, 8);
  const list = picks.length ? picks : matches.slice(0, 8);
  const m = list[pos % list.length];
  useEffect(() => {
    set(null);
    if (!m?.card && m?.source !== "CricketData") return;
    const controller = new AbortController();
    fetch(m.card ? "/api/cricket/card/" + m.card : "/cards/" + m.id + ".json", {
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((c) => {
        if (!controller.signal.aborted) set(c);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [m?.card, m?.id, m?.updated]);
  if (!m)
    return (
      <section className="spotlight welcome">
        <small>KRiKBUZZ LIVE</small>
        <h1>Cricket today</h1>
        <p>
          {busy
            ? "Checking the latest scores…"
            : "No fixtures to show right now."}
        </p>
        <a href="#history">
          Browse results <ArrowRight size={16} />
        </a>
      </section>
    );
  const players =
    card && (card.id === m.id || card.fixture === m.id)
      ? card.squads
          ?.slice(0, 2)
          .map((s) => {
            const bat = card.innings
              .filter((i) => i.team === s.team)
              .flatMap((i) => i.bat)
              .filter((b) => b[1] != null)
              .sort((a, b) => b[1] - a[1]);
            const player =
              s.players.find((p) => p[0] === bat[0]?.[0]) ||
              s.players.find((p) => p[2]);
            if (!player) return null;
            return {
              name: player[0],
              path: player[2],
              stat:
                bat[0]?.[0] === player[0] &&
                (m.finished ||
                  Number.parseInt(
                    m.teams.find((t) => t.name === s.team)?.score,
                  ) >= bat[0][1])
                  ? bat[0][1] + " runs"
                  : s.team,
            };
          })
          .filter(Boolean)
      : [];
  return (
    <section
      className="spotlight"
      onTouchStart={(e) => (touch.current = e.touches[0])}
      onTouchEnd={(e) => {
        if (!touch.current) return;
        const x = e.changedTouches[0].clientX - touch.current.clientX,
          y = e.changedTouches[0].clientY - touch.current.clientY;
        if (Math.abs(x) > 48 && Math.abs(x) > Math.abs(y) * 1.5)
          move((pos + (x < 0 ? 1 : -1) + list.length) % list.length);
        touch.current = null;
      }}
    >
      <div className="row spotTop">
        <span
          className={
            "pulse " +
            (m.finished || m.coverage === "unavailable" ? "neutral" : "")
          }
        >
          {m.finished
            ? "MATCH OVER"
            : m.coverage === "unavailable"
              ? "SCORE UPDATE"
              : "● LIVE"}
        </span>
        <span>
          {m.format} {m.title !== m.format ? "· " + m.title : ""}
        </span>
        <div className="grow" />
        <Save match={m} saved={!!saved[m.id]} toggle={toggle} />
      </div>
      <div
        className="spotContent"
        key={m.id}
        onClick={(e) => {
          if (
            !m.finished &&
            !m.scheduled &&
            !e.target.closest("button,a") &&
            !window.getSelection()?.toString()
          )
            open(m);
        }}
      >
        <div className="spotScore">
          <h2>{m.series}</h2>
          {m.teams.map((t) => (
            <div className="spotTeam" key={t.name}>
              <Photo path={t.logo} name={t.name} />
              <span>{t.name}</span>
              <strong key={t.score}>{t.score || "–"}</strong>
              <small>{t.detail}</small>
            </div>
          ))}
          <p>{m.status}</p>
          {m.checked && !m.finished && (
            <small className="asOf">
              Delayed feed · Checked{" "}
              {new Date(m.checked).toLocaleTimeString("en-IN")}
            </small>
          )}
        </div>
        {!!players?.length && (
          <div className="stars">
            {players.map((p) => (
              <div key={p.name}>
                <Photo player name={p.name} path={p.path} />
                <strong>{p.name}</strong>
                <small>{p.stat}</small>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="row spotFoot">
        <button className="primary" onClick={() => open(m)}>
          Match centre <ArrowRight />
        </button>
        <div className="grow" />
        {list.length > 1 && (
          <>
            <button
              aria-label="Previous featured match"
              onClick={() => move((pos + list.length - 1) % list.length)}
            >
              <ChevronLeft />
            </button>
            <small>
              {(pos % list.length) + 1} / {list.length}
            </small>
            <button
              aria-label="Next featured match"
              onClick={() => move((pos + 1) % list.length)}
            >
              <ChevronRight />
            </button>
          </>
        )}
      </div>
    </section>
  );
}

const classics = [
  {
    id: 1490442,
    clip: "j8R2cl8xA70",
    title: "Australia Women vs India Women",
    source: "ICC · Women's World Cup semi-final · 2025",
  },
  {
    id: 1415755,
    clip: "3yiWqnKl7lQ",
    title: "India vs South Africa",
    source: "ICC · T20 World Cup final · 2024",
  },
  {
    id: 1426559,
    clip: "lecHBYPpjZM",
    title: "Australia vs India",
    source: "Cricket Australia · Sydney Test · Day 3 · 2025",
  },
  {
    id: 1384439,
    clip: "YqKYpgZ9FWU",
    title: "India vs Australia",
    source: "ICC · Cricket World Cup final · 2023",
  },
];
function clipFor(m) {
  const official = classics.find((c) => c.id === m.id)?.clip;
  if (official) return official;
  try {
    const u = new URL(m.highlights);
    const id =
      u.hostname === "youtu.be"
        ? u.pathname.slice(1)
        : [
              "youtube.com",
              "www.youtube.com",
              "m.youtube.com",
              "www.youtube-nocookie.com",
            ].includes(u.hostname)
          ? u.searchParams.get("v") ||
            u.pathname.match(/^\/(?:embed|shorts)\/([\w-]{11})$/)?.[1]
          : null;
    if (/^[A-Za-z0-9_-]{11}$/.test(id || "")) return id;
  } catch {}
}
function Film({ id, title }) {
  return (
    <iframe
      className="clip"
      title={title + " highlights"}
      loading="lazy"
      src={"https://www.youtube-nocookie.com/embed/" + id + "?rel=0"}
      allow="encrypted-media; picture-in-picture; fullscreen"
      allowFullScreen
    />
  );
}
export function Classics() {
  return (
    <section className="classics">
      <h2>Classic matches</h2>
      <div>
        {classics.map((c) => (
          <article key={c.id}>
            <Film id={c.clip} title={c.title} />
            <h3>{c.title}</h3>
            <small>{c.source}</small>
          </article>
        ))}
      </div>
    </section>
  );
}

function Recap({ match: m }) {
  const canvas = useRef(),
    video = useRef();
  const [card, set] = useState(null),
    [playing, play] = useState(true),
    [elapsed, time] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    if (!m.card) return;
    fetch("/api/cricket/card/" + m.card, { signal: c.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then(set)
      .catch(() => {});
    return () => c.abort();
  }, [m.card]);
  const scenes = [
    [m.series, m.teams.map((t) => t.short || t.name).join(" vs "), m.title],
    ...m.teams.map((t) => [
      t.name,
      t.score || "Score pending",
      t.detail || m.format,
    ]),
    ...(card?.innings || []).flatMap((i) => {
      const best = i.bat
        .filter((b) => b[1] != null)
        .sort((a, b) => b[1] - a[1])[0];
      const bowler = i.bowl.slice().sort((a, b) => b[4] - a[4])[0];
      return [
        ...(best
          ? [
              [
                i.team + " • Leading batter",
                best[0],
                best[1] + " runs off " + best[2] + " balls",
              ],
            ]
          : []),
        ...(bowler
          ? [
              [
                i.team + " innings • Bowling",
                bowler[0],
                bowler[4] + " wickets for " + bowler[3] + " runs",
              ],
            ]
          : []),
      ];
    }),
    [
      m.finished ? "Result" : "Match status",
      m.status || "Awaiting update",
      m.venue,
    ],
  ];
  const duration = scenes.length * 3;
  useEffect(() => {
    const el = canvas.current,
      player = video.current;
    if (!el.captureStream) return;
    const stream = el.captureStream(20);
    player.srcObject = stream;
    player.play().catch(() => {
      player.hidden = true;
      el.hidden = false;
    });
    el.hidden = true;
    return () => stream.getTracks().forEach((t) => t.stop());
  }, []);
  useEffect(() => {
    if (!playing) return;
    const start = performance.now() - elapsed * 1000;
    const timer = setInterval(() => {
      const next = (performance.now() - start) / 1000;
      time(Math.min(next, duration));
      if (next >= duration) play(false);
    }, 50);
    return () => clearInterval(timer);
  }, [playing, duration]);
  useEffect(() => {
    const ctx = canvas.current.getContext("2d");
    const idx = Math.min(Math.floor(elapsed / 3), scenes.length - 1);
    const g = ctx.createLinearGradient(0, 0, 960, 540);
    g.addColorStop(0, "#08224e");
    g.addColorStop(1, "#081123");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 960, 540);
    ctx.strokeStyle = "#285383";
    ctx.lineWidth = 3;
    for (let k = 0; k < 8; k++) {
      ctx.beginPath();
      ctx.arc(870, 580, 140 + 42 * k + elapsed * 3, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = "#bdff53";
    ctx.font = "bold 26px system-ui";
    ctx.fillText("KRIKBUZZ   /   SCORE RECAP", 48, 62);
    ctx.textAlign = "center";
    scenes[idx].forEach((s, j) => {
      ctx.font = "bold " + [32, 65, 32][j] + "px system-ui";
      ctx.fillStyle = ["#b5d5ff", "white", "#bdff53"][j];
      ctx.fillText(
        s || "",
        480,
        190 + j * 94 + Math.max(0, 14 - (elapsed - idx * 3) * 75),
        880,
      );
    });
    ctx.textAlign = "left";
    ctx.fillStyle = "#bdff53";
    ctx.fillRect(0, 530, (960 * elapsed) / duration, 10);
  }, [elapsed, card]);
  return (
    <div className="recap">
      <video ref={video} muted playsInline aria-label="Animated score recap" />
      <canvas ref={canvas} width="960" height="540" />
      <div className="row">
        <button
          aria-label={playing ? "Pause recap" : "Play recap"}
          onClick={() => {
            if (elapsed >= duration) time(0);
            play(!playing);
          }}
        >
          {playing ? <Pause /> : elapsed >= duration ? <RotateCcw /> : <Play />}
        </button>
        <small>
          {Math.floor(elapsed)}s / {duration}s · Score recap
        </small>
      </div>
    </div>
  );
}

export function Media({ match: m }) {
  const [mode, show] = useState("");
  const clip = clipFor(m);
  return (
    <div className="media">
      <div className="row">
        {clip && (
          <button
            aria-expanded={mode === "film"}
            onClick={() => show(mode === "film" ? "" : "film")}
          >
            <Clapperboard />
            Highlights
          </button>
        )}
        <button
          aria-expanded={mode === "recap"}
          onClick={() => show(mode === "recap" ? "" : "recap")}
        >
          <Play size={14} fill="currentColor" />
          Score recap
        </button>
      </div>
      {mode === "film" && <Film id={clip} title={m.series} />}
      {mode === "recap" && (
        <>
          <Recap match={m} />
          {!clip && (
            <small>
              Match footage unavailable. Recap uses published scores.
            </small>
          )}
        </>
      )}
    </div>
  );
}
