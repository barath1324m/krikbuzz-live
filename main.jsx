import React, { useState as state, useEffect as effect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  Radio,
  ChartColumn,
  MessageCircle,
  Send,
  Sparkles,
  Trophy,
  Crosshair,
  Mic,
  X,
  Bell,
  ChevronRight,
  MapPin,
  UserRound,
  Volume2,
  VolumeX,
} from "lucide-react";
import "./style.css";

const path = "/api/matches/demo/",
  read = (k) => JSON.parse(localStorage.getItem(k) || "null"),
  save = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const teams = ["India", "Australia"],
  code = ["IND", "AUS"];
const players = [
  "S. Gill,Y. Jaiswal,S. Yadav,T. Varma,H. Pandya,R. Singh,A. Patel,K. Yadav,J. Bumrah,A. Singh,M. Siraj",
  "T. Head,M. Marsh,J. Inglis,G. Maxwell,T. David,M. Stoinis,M. Wade,P. Cummins,M. Starc,A. Zampa,J. Hazlewood",
].map((t) => t.split(","));
const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
async function api(p, data) {
  const r = await fetch(p.startsWith("/") ? p : path + p, {
    method: data ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + read("login")?.token,
    },
    body: JSON.stringify(data),
  });
  if (!r.ok)
    throw Error(
      {
        400: "Check the fields and try again.",
        401: "Sign in again or check your credentials.",
        409: "Already registered, picked or locked.",
        422: "Message blocked by moderation.",
        429: "Slow down. Try again in ten seconds.",
      }[r.status] || "Service unavailable. Try again.",
    );
  return r.json();
}
function Stadium() {
  return (
    <svg className="stadium" viewBox="0 0 700 260" aria-hidden="true">
      <defs>
        <radialGradient id="light">
          <stop stopColor="white" />
          <stop offset=".17" stopColor="#96d9ff" stopOpacity=".55" />
          <stop offset="1" stopColor="#357bff" stopOpacity="0" />
        </radialGradient>
        <pattern
          id="crowd"
          width="51"
          height="13"
          patternUnits="userSpaceOnUse"
        >
          {Array.from({ length: 39 }, (_, i) => (
            <circle
              key={i}
              cx={(i * 23) % 51}
              cy={(i * i * 7) % 13}
              r={i % 3 === 0 ? 1 : 0.6}
              fill={["#a1cdff", "#547ac5", "#fff", "#ffbd69"][i % 4]}
            />
          ))}
        </pattern>
      </defs>
      {[
        [220, 106, 0.6],
        [423, 52, 1],
        [638, 84, 0.8],
      ].map(([x, y, s]) => (
        <g
          key={x}
          transform={"translate(" + x + " " + y + ") scale(" + s + ")"}
        >
          <path d="M0 0L15 160" stroke="#7198d4" strokeWidth="5" />
          <circle r="135" fill="url(#light)" />
          <g transform="rotate(-12)">
            {Array.from({ length: 60 }, (_, i) => (
              <rect
                key={i}
                x={(i % 12) * 6 - 36}
                y={Math.floor(i / 12) * 5 - 12}
                width="5"
                height="4"
                fill="#fff"
              />
            ))}
          </g>
        </g>
      ))}
      {[0, 32, 64].map((y) => (
        <g transform={"translate(0 " + y + ")"} key={y}>
          <path d="M0 120Q400 199 700 96V138Q400 229 0 160Z" fill="#132753" />
          <path
            d="M0 128Q400 207 700 104V131Q400 220 0 155Z"
            fill="url(#crowd)"
          />
          <path
            d="M0 120Q400 199 700 96"
            stroke="#599bef"
            strokeWidth="3"
            fill="none"
          />
        </g>
      ))}
      <ellipse
        cx="420"
        cy="271"
        rx="350"
        ry="39"
        fill="#387d6a"
        stroke="#a4e9ca"
        strokeWidth="3"
      />
    </svg>
  );
}
function Chip({ b }) {
  const v = b.wicket ? "W" : b.wide ? "Wd" : b.runs;
  return <b className={"chip c" + v}>{v}</b>;
}
function Flag({ team }) {
  if (!team)
    return (
      <span className="flag f0" aria-hidden="true">
        ☸
      </span>
    );
  return (
    <svg className="flag f1" viewBox="0 0 36 24" aria-hidden="true">
      <path
        stroke="white"
        strokeWidth="3"
        d="M0 0L18 12M0 12L18 0M9 0V12M0 6H18"
      />
      <path stroke="#e53951" strokeWidth="1.6" d="M9 0V12M0 6H18" />
      {[
        [9, 18, 3.4],
        [26, 4, 1.8],
        [21, 11, 1.7],
        [32, 9, 1.8],
        [28, 13, 1],
        [26, 19, 2],
      ].map(([x, y, r]) => (
        <path
          key={y}
          fill="white"
          transform={`translate(${x} ${y}) scale(${r})`}
          d="M0 -1L.3 -.4L1 -.25L.5 .2L.6 1L0 .55L-.6 1L-.5 .2L-1 -.25L-.3 -.4Z"
        />
      ))}
    </svg>
  );
}
import Cricket from "./Cricket.jsx";
function App() {
  const [balls, set] = state(read("balls") || []),
    [live, status] = state(false),
    [tab, select] = state(0),
    [side, switchTo] = state(0),
    [auth, login] = state(read("login")),
    [modal, show] = state(""),
    [error, warn] = state(""),
    [chat, messages] = state([]),
    [board, rank] = state([]),
    [answer, reply] = state(""),
    [pick, choose] = state(read("pick")),
    [sound, mute] = state(false),
    [alerts, alertMe] = state(false);
  const seq = useRef(balls.at(-1)?.seq || 0),
    prefs = useRef({}),
    stream = useRef();
  prefs.current = { sound, alerts };
  effect(() => {
    let socket,
      retry,
      stale,
      disposed = false;
    function connect() {
      if (disposed) return;
      socket = new WebSocket(
        (location.protocol === "https:" ? "wss://" : "ws://") +
          location.host +
          "/ws?matchId=demo&since=" +
          seq.current,
      );
      const heartbeat = () => {
        clearTimeout(stale);
        stale = setTimeout(() => socket.close(), 9000);
      };
      socket.onopen = () => {
        status(true);
        heartbeat();
        api("leaderboard")
          .then((x) => rank(x.leaderboard))
          .catch(() => warn("Leaderboard unavailable"));
        api("chat")
          .then((x) =>
            messages((old) => [
              ...x.messages,
              ...old.filter((c) => c.stamp > (x.messages.at(-1)?.stamp || 0)),
            ]),
          )
          .catch(() => warn("Chat unavailable"));
      };
      socket.onclose = () => {
        if (disposed) return;
        status(false);
        clearTimeout(stale);
        retry = setTimeout(connect, 1400);
      };
      socket.onmessage = (e) => {
        const b = JSON.parse(e.data);
        if (b.type === "ball") {
          heartbeat();
          if (b.seq <= seq.current) return;
          if (seq.current && b.seq !== seq.current + 1) return socket.close();
          seq.current = b.seq;
          set((a) => [...a, b].slice(-160));
          if (Date.now() - b.stamp < 4000) {
            if (b.wicket && prefs.current.alerts)
              navigator.serviceWorker?.ready.then((r) =>
                r.showNotification("Wicket! " + b.batter, {
                  body: b.commentary,
                }),
              );
            if (prefs.current.sound && (b.wicket || b.runs >= 4))
              speechSynthesis.speak(new SpeechSynthesisUtterance(b.commentary));
          }
        } else if (b.type === "chat") messages((a) => [...a, b].slice(-50));
        else if (b.type === "board") rank(b.data.leaderboard);
        else if (b.type === "commentary")
          set((a) =>
            a.map((v) =>
              v.seq === b.seq ? { ...v, commentary: b.commentary } : v,
            ),
          );
      };
    }
    async function start() {
      if (!seq.current) {
        try {
          const { matches } = await api("/api/matches");
          seq.current = Math.max(0, matches[0].score.seq - 150);
        } catch {}
      }
      connect();
    }
    start();
    return () => {
      disposed = true;
      clearTimeout(stale);
      clearInterval(retry);
      socket?.close();
    };
  }, []);
  effect(() => {
    if (balls.length) save("balls", balls);
  }, [balls]);
  effect(() => {
    if (stream.current) stream.current.scrollTop = stream.current.scrollHeight;
  }, [chat, side]);
  const m = balls.at(-1);
  if (!m)
    return (
      <main role="status">
        {navigator.onLine
          ? "Connecting to the match…"
          : "Offline • Connect once to save the scorecard."}
      </main>
    );
  const i = (m.innings - 1) % 2,
    current = balls.filter((b) => b.innings === m.innings),
    over = current.filter((b) => b.over === m.over),
    next = m.over + 1;
  const chosen =
    auth &&
    pick?.email === auth.user.email &&
    pick.innings === m.innings &&
    pick.over === next &&
    pick.bucket;
  async function act(fn) {
    warn("");
    try {
      await fn();
    } catch (e) {
      warn(e.message);
    }
  }
  function member(fn) {
    auth ? act(fn) : show("login");
  }
  function ask(question) {
    switchTo(1);
    reply("Checking the scorecard…");
    act(async () => {
      try {
        reply((await api("ask", { question })).answer);
      } catch (e) {
        reply("");
        throw e;
      }
    });
  }
  const nav = ["Live feed", "Scorecard", "Leaderboard"];
  return (
    <>
      <header>
        <div className="wrap row">
          <strong className="brand">
            <img src="/ball.svg" alt="" />
            Krik<span>buzz</span>
          </strong>
          <span className="badge">
            <Radio size={15} /> DEMO
          </span>
          <div className="grow" />
          <button
            aria-label="Read boundaries and wickets"
            aria-pressed={sound}
            onClick={() => mute(!sound)}
          >
            {sound ? <Volume2 /> : <VolumeX />}
          </button>
          <button
            aria-label="Wicket alerts"
            aria-pressed={alerts}
            onClick={() =>
              act(async () => {
                if (alerts) return alertMe(false);
                if (
                  !window.Notification ||
                  !navigator.serviceWorker ||
                  (await Notification.requestPermission()) !== "granted"
                )
                  throw Error(
                    "Enable notifications on HTTPS for wicket alerts.",
                  );
                alertMe(true);
              })
            }
          >
            <Bell />
          </button>
          <button
            className="primary"
            onClick={() => show(auth ? "account" : "login")}
          >
            <UserRound />
            {auth ? auth.user.name : "Sign in"}
          </button>
        </div>
      </header>
      <main className="wrap">
        <div className="row switches">
          <a href="#live">Live scores</a>
          <a href="#history">Match history</a>
          <a href="#demo" aria-current="page">
            Demo
          </a>
        </div>
        <div className="row context">
          <span className={live ? "online" : ""}>
            ● {live ? "LIVE" : "RECONNECTING"}
          </span>{" "}
          T20 International <small> / </small> Demo match{" "}
          <div className="grow" />
          <span className="venue">
            <MapPin size={14} /> Wankhede Stadium, Mumbai
          </span>
        </div>
        <section className="hero">
          <Stadium />
          <div className="shade" />
          <div className="row teams">
            <Flag team={i} />
            {teams[i]}
            <small>vs</small>
            <Flag team={1 - i} />
            {teams[1 - i]}
          </div>
          <div className="score" aria-live="polite">
            {m.score}
            <span>/{m.wickets}</span>{" "}
            <small>
              {m.overs} <em>/ 20 ov</em>
            </small>
          </div>
          <div className="sub">
            {m.ended
              ? "Innings complete"
              : i
                ? "Australia need " +
                  (m.target - m.score) +
                  " off " +
                  (120 - m.legal) +
                  " balls"
                : "India batting first"}{" "}
            <span>•</span> CRR <b>{m.runRate.toFixed(2)}</b>
            {i === 1 && "  •  Target " + m.target}
          </div>
          <div className="strip row">
            <label>THIS OVER</label>
            <div className="row chips">
              {over.map((b) => (
                <Chip b={b} key={b.seq} />
              ))}
              {Array.from(
                { length: 6 - over.filter((b) => !b.wide).length },
                (_, k) => (
                  <i key={k} />
                ),
              )}
            </div>
            <b>
              {m.overRuns} {m.overRuns === 1 ? "run" : "runs"}
            </b>
          </div>
        </section>
        <nav>
          {["Match", "Predict", "Fan chat", "Ask AI"].map((n, k) => (
            <button
              key={n}
              onClick={() => {
                if (k > 1) switchTo(k - 2);
                document
                  .querySelector(
                    [".columns", ".predict", "aside .tabs", "aside .tabs"][k],
                  )
                  .scrollIntoView();
              }}
            >
              {n}
            </button>
          ))}
        </nav>
        <div className="columns">
          <div>
            <section className="panel">
              <div className="tabs">
                {nav.map((n, k) => (
                  <button
                    key={n}
                    aria-pressed={tab === k}
                    onClick={() => select(k)}
                  >
                    {[<Activity />, <ChartColumn />, <Trophy />][k]}
                    {n}
                  </button>
                ))}
              </div>
              {tab === 0 ? (
                <div className="feed">
                  {current
                    .slice()
                    .reverse()
                    .map((b, k) => (
                      <article key={b.seq}>
                        <time>{b.overs}</time>
                        <Chip b={b} />
                        <div>
                          <strong>
                            {b.bowler} <small>to</small> {b.batter}
                          </strong>
                          <p>{b.commentary.split("—").at(-1)}</p>
                          {b.highlights?.map((h) => (
                            <p key={h}>{h}</p>
                          ))}
                        </div>
                        <small>
                          {b.score}/{b.wickets}
                        </small>
                      </article>
                    ))}
                </div>
              ) : tab === 1 ? (
                <table>
                  <thead>
                    <tr>
                      <th>Batting • {code[i]}</th>
                      <th>R</th>
                      <th>B</th>
                      <th>SR</th>
                    </tr>
                  </thead>
                  <tbody>
                    {players[i].map((n, k) => (
                      <tr key={n}>
                        <td>
                          {n}
                          {k === m.striker && !m.ended ? " *" : ""}
                        </td>
                        <td>{m.totals[k]}</td>
                        <td>{m.faced[k]}</td>
                        <td>
                          {m.faced[k]
                            ? ((100 * m.totals[k]) / m.faced[k]).toFixed(1)
                            : "–"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : board.length ? (
                board.map((u, k) => (
                  <div className="row rank" key={k}>
                    <b>#{k + 1}</b>
                    {u.name}
                    <div className="grow" />
                    {u.points} pts
                  </div>
                ))
              ) : (
                <p className="empty">
                  First points appear after a predicted over ends.
                </p>
              )}
            </section>
          </div>
          <aside>
            <section className="panel predict">
              <h3>
                <Crosshair />
                Predict the over <span>+10 PTS</span>
              </h3>
              {m.ended || next > 20 ? (
                <p>Predictions reopen next innings.</p>
              ) : (
                <>
                  <p>
                    {chosen
                      ? "Locked in for over " + next
                      : "How many runs in over " + next + "?"}
                  </p>
                  <div className="options">
                    {["0-5", "6-10", "11+"].map((bucket) => (
                      <button
                        key={bucket}
                        disabled={!!chosen || !live}
                        aria-pressed={chosen === bucket}
                        onClick={() =>
                          member(async () => {
                            const p = await api("predictions", {
                              innings: m.innings,
                              over: next,
                              bucket,
                            });
                            p.email = auth.user.email;
                            save("pick", p);
                            choose(p);
                          })
                        }
                      >
                        {bucket}
                      </button>
                    ))}
                  </div>
                  <small>Exact +10 • Adjacent +3 • Locks on first ball</small>
                </>
              )}
            </section>
            <section className="panel">
              <div className="tabs">
                <button aria-pressed={!side} onClick={() => switchTo(0)}>
                  <MessageCircle />
                  Fan chat
                </button>
                <button aria-pressed={!!side} onClick={() => switchTo(1)}>
                  <Sparkles />
                  Ask the match
                </button>
              </div>
              <div className="stream" ref={stream} aria-live="polite">
                {side ? (
                  <>
                    {[
                      "Who is the top scorer?",
                      "What is the run rate?",
                      "What happened last ball?",
                    ].map((q) => (
                      <button key={q} onClick={() => ask(q)}>
                        {q}
                        <ChevronRight />
                      </button>
                    ))}
                    <p>{answer}</p>
                  </>
                ) : chat.length ? (
                  chat.map((c, k) => (
                    <p key={k}>
                      <strong>{c.name}</strong> {c.text}
                    </p>
                  ))
                ) : (
                  <p className="empty">
                    Start the conversation about this over.
                  </p>
                )}
              </div>
              <form
                className="composer"
                key={side}
                onSubmit={(e) => {
                  e.preventDefault();
                  let input = e.target.elements.text;
                  if (side) {
                    ask(input.value);
                    input.value = "";
                  } else
                    member(async () => {
                      await api("chat", { text: input.value });
                      input.value = "";
                    });
                }}
              >
                <input
                  name="text"
                  aria-label={side ? "Ask a question" : "Chat message"}
                  required
                  maxLength={side ? 240 : 300}
                  placeholder={
                    side ? "Ask about this innings…" : "Send a message…"
                  }
                />
                {!!side && Speech && (
                  <button
                    type="button"
                    aria-label="Voice question"
                    onClick={() => {
                      let r = new Speech();
                      r.lang = "en-IN";
                      r.onresult = (e) => ask(e.results[0][0].transcript);
                      r.onerror = () => warn("Voice input unavailable");
                      r.start();
                    }}
                  >
                    <Mic />
                  </button>
                )}
                <button aria-label="Send" className="primary">
                  <Send />
                </button>
              </form>
            </section>
          </aside>
        </div>
      </main>
      {modal && (
        <dialog
          ref={(d) => {
            if (d && !d.open) d.showModal();
          }}
          onCancel={() => show("")}
        >
          <button className="close" aria-label="Close" onClick={() => show("")}>
            <X />
          </button>
          {modal === "account" ? (
            <>
              <h2>{auth.user.name}</h2>
              <button
                onClick={() => {
                  login(null);
                  save("login", null);
                  show("");
                }}
              >
                Sign out
              </button>
            </>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                let data = Object.fromEntries(new FormData(e.target));
                act(async () => {
                  let a = await api("/api/auth/" + modal, data);
                  login(a);
                  save("login", a);
                  show("");
                });
              }}
            >
              <h2>{modal === "login" ? "Sign in" : "Create account"}</h2>
              {modal === "signup" && (
                <input
                  name="name"
                  required
                  placeholder="Display name"
                  maxLength="40"
                />
              )}
              <input type="email" name="email" required placeholder="Email" />
              <input
                type="password"
                name="password"
                required
                minLength="8"
                placeholder="Password (8+ characters)"
              />
              <button className="primary">Continue</button>
              <button
                type="button"
                onClick={() => {
                  warn("");
                  show(modal === "login" ? "signup" : "login");
                }}
              >
                {modal === "login" ? "Create account" : "Sign in instead"}
              </button>
            </form>
          )}
          <p role="alert">{error}</p>
        </dialog>
      )}
      {error && !modal && (
        <button className="toast" role="alert" onClick={() => warn("")}>
          {error}
          <X />
        </button>
      )}
    </>
  );
}
function Router() {
  const [hash, route] = state(location.hash);
  effect(() => {
    const change = () => {
      route(location.hash);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  return hash === "#demo" ? (
    <App />
  ) : (
    <Cricket key={hash} history={hash === "#history"} />
  );
}
createRoot(document.getElementById("root")).render(<Router />);
if ("serviceWorker" in navigator && import.meta.env.PROD)
  navigator.serviceWorker.register("/sw.js");
