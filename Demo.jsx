import React, { useState, useContext, useEffect, useRef } from "react";
import { Header, read } from "./Home.jsx";
import { Session, call } from "./MatchRoom.jsx";
import "./demo.css";
import { Fan } from "./Fan.jsx";
import { Stadium, Awards, Turning, line } from "./Stadium.jsx";
const room = "/api/matches/demo/";
const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
function remember(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {}
}
export default function Demo({ embedded = false }) {
  const { user } = useContext(Session),
    token = user?.token;
  const [balls, feed] = useState(() => read("demoFeed", [])),
    [status, setStatus] = useState("Connecting…"),
    [chat, messages] = useState([]),
    [board, rank] = useState([]),
    [answer, respond] = useState(""),
    [error, warn] = useState(""),
    [pick, selected] = useState(null),
    [summary, report] = useState(() => read("demoSummary", null)),
    [push, setPush] = useState(false),
    [listening, listen] = useState(false);
  const { prefs } = useContext(Fan);
  const [lang, language] = useState(prefs.lang),
    [pulse, measure] = useState(() => read("pulse", null)),
    [delay, lag] = useState(null),
    [recovered, count] = useState(0);
  const cut = useRef(),
    clock = useRef(),
    previous = useRef([]),
    [moves, move] = useState([]);
  useEffect(() => {
    let active = true;
    async function sample() {
      const start = Date.now();
      try {
        const data = await call(room + "pulse"),
          end = Date.now();
        if (!active) return;
        if (end - start < 1500) clock.current = (start + end) / 2 - data.time;
        measure(data);
        remember("pulse", data);
      } catch {}
    }
    sample();
    const interval = setInterval(sample, 15000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);
  useEffect(() => {
    move(
      board.map((x, i) => {
        const old = previous.current.findIndex((y) => y.name === x.name);
        return old < 0 ? 0 : old - i;
      }),
    );
    previous.current = board;
  }, [board]);
  const m = balls.at(-1),
    speech = useRef();
  const [cloud, enableCloud] = useState(false),
    [recording, record] = useState(false);
  const pushConfig = useRef(),
    recorder = useRef();
  useEffect(() => {
    call("/api/voice")
      .then((x) => enableCloud(x.enabled))
      .catch(() => {});
    if (navigator.serviceWorker && window.PushManager)
      Promise.all([navigator.serviceWorker.ready, call(room + "push")])
        .then(([reg, key]) => {
          pushConfig.current = { reg, key: key.publicKey };
        })
        .catch(() => {});
    return () => {
      if (recorder.current) {
        recorder.current.onstop = null;
        recorder.current.stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);
  useEffect(() => {
    let stopped = false,
      ws,
      timer,
      watch,
      held = false,
      connected = false,
      replay = 0,
      last = m?.seq || 0;
    const retry = () => {
      if (stopped || held) return;
      setStatus(navigator.onLine ? "Reconnecting…" : "Offline · saved score");
      clearTimeout(timer);
      timer = setTimeout(connect, 1500);
    };
    async function connect() {
      try {
        const current = (await call("/api/matches")).matches[0].score;
        if (stopped) return;
        if (!last || current.seq < last) {
          last = Math.max(0, current.seq - 260);
          feed([]);
        }
        const url = new URL(
          "/ws",
          import.meta.env.VITE_API_ORIGIN || location.origin,
        );
        url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
        url.searchParams.set("matchId", "demo");
        url.searchParams.set("since", last);
        replay = connected ? Math.max(0, current.seq - last) : 0;
        ws = new WebSocket(url);
        cut.current = () => {
          held = true;
          setStatus("Simulated disconnect");
          lag(null);
          count(0);
          clearTimeout(watch);
          ws.close();
          timer = setTimeout(() => {
            held = false;
            connect();
          }, 7000);
        };
        function arm() {
          clearTimeout(watch);
          watch = setTimeout(() => ws.close(), 10000);
        }
        arm();
        ws.onclose = () => {
          clearTimeout(watch);
          retry();
        };
        ws.onopen = () => {
          arm();
          setStatus(last >= current.seq ? "Live" : "Catching up…");
          call(room + "chat")
            .then((r) =>
              messages((old) =>
                [
                  ...new Map(
                    [...r.messages, ...old].map((x) => [
                      x.stamp + "/" + x.name + "/" + x.text,
                      x,
                    ]),
                  ).values(),
                ]
                  .sort((a, b) => a.stamp - b.stamp)
                  .slice(-50),
              ),
            )
            .catch(() => warn("Chat unavailable"));
          call(room + "leaderboard")
            .then((r) => rank(r.leaderboard))
            .catch(() => warn("Leaderboard unavailable"));
          call(room + "summary")
            .then((r) => {
              if (r.highlights)
                report((old) => (old?.innings > r.innings ? old : r));
            })
            .catch(() => {});
        };
        const pending = [];
        const onClose = ws.onclose;
        ws.onclose = () => {
          if (pending.length && !stopped)
            feed((old) => [...old, ...pending].slice(-320));
          onClose();
        };
        ws.onmessage = ({ data }) => {
          if (stopped || held) return;
          const b = JSON.parse(data);
          if (b.type === "ball") {
            arm();
            if (b.seq <= last) return;
            if (b.seq !== last + 1) {
              ws.close();
              return;
            }
            last = b.seq;
            if (last > current.seq && clock.current != null)
              lag(
                Math.max(0, Math.round(Date.now() - clock.current - b.stamp)),
              );
            if (last >= current.seq) {
              if (replay) {
                count(replay);
                replay = 0;
              }
              connected = true;
            }
            pending.push(b);
            if (last >= current.seq || pending.length >= 320) {
              const batch = pending.splice(0);
              feed((old) => [...old, ...batch].slice(-320));
            }
            if (b.ended) report((old) => (old?.innings >= b.innings ? old : b));
            if (last >= current.seq) setStatus("Live");
          }
          if (b.type === "chat")
            messages((old) =>
              [...old, { ...b, liveReaction: true }].slice(-50),
            );
          if (b.type === "board") rank(b.data.leaderboard);
          if (b.type === "summary") report(b);
          if (b.type === "commentary")
            feed((old) =>
              old.map((x) =>
                x.seq === b.seq ? { ...x, commentary: b.commentary } : x,
              ),
            );
        };
      } catch {
        retry();
      }
    }
    connect();
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearTimeout(watch);
      ws?.close();
      speech.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (balls.length) remember("demoFeed", balls);
  }, [balls]);
  useEffect(() => {
    if (summary) remember("demoSummary", summary);
  }, [summary]);
  useEffect(() => {
    if (navigator.serviceWorker)
      navigator.serviceWorker.ready
        .then((r) => r.pushManager?.getSubscription())
        .then((s) => setPush(!!s))
        .catch(() => {});
  }, []);
  const next =
    m &&
    (m.ended || m.over === 20
      ? { innings: m.innings + 1, over: 1 }
      : { innings: m.innings, over: m.over + 1 });
  const key = next && [user?.user.email, next.innings, next.over].join("/");
  const choice =
    pick && pick.key === key ? pick.bucket : read("demoPick/" + key, null);
  async function run(fn) {
    warn("");
    try {
      await fn();
    } catch (e) {
      warn(e.message);
    }
  }
  function ask(question) {
    run(async () => {
      respond("Checking the scorecard…");
      try {
        respond((await call(room + "ask", { question })).answer);
      } catch (e) {
        respond("");
        throw e;
      }
    });
  }
  function mic() {
    run(() => {
      const s = (speech.current = new Speech());
      s.lang = "en-IN";
      let received = false;
      const timer = setTimeout(() => s.abort(), 15000);
      s.onresult = (e) => {
        received = true;
        ask(e.results[0][0].transcript);
      };
      s.onerror = () => {
        received = true;
        warn("Voice unavailable. Type your question instead.");
      };
      s.onend = () => {
        clearTimeout(timer);
        listen(false);
        if (!received)
          warn("No speech detected. Try again or type your question.");
      };
      s.start();
      listen(true);
    });
  }
  async function whisper() {
    if (recording) {
      recorder.current?.stop();
      return;
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    try {
      const mimeType = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "audio/mp4";
      const rec = (recorder.current = new MediaRecorder(stream, { mimeType }));
      const chunks = [];
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        record(false);
        recorder.current = null;
        run(async () => {
          const form = new FormData();
          form.append(
            "audio",
            new Blob(chunks, { type: mimeType }),
            "voice." + mimeType.split("/")[1],
          );
          const res = await fetch(
            (import.meta.env.VITE_API_ORIGIN || "") + "/api/voice",
            {
              method: "POST",
              body: form,
              headers: { Authorization: "Bearer " + token },
            },
          );
          if (!res.ok)
            throw Error(
              "Could not transcribe. Please try again or type the question.",
            );
          const data = await res.json();
          respond(data.question + " — " + data.answer);
        });
      };
      rec.start();
      record(true);
      setTimeout(() => {
        if (rec.state === "recording") rec.stop();
      }, 6000);
    } catch (e) {
      stream.getTracks().forEach((t) => t.stop());
      throw e;
    }
  }
  async function alerts() {
    if (!navigator.serviceWorker || !window.PushManager)
      throw Error("Push requires a supported browser on HTTPS.");
    if (!pushConfig.current)
      throw Error("Notification settings are loading. Try again shortly.");
    const { reg, key: publicKey } = pushConfig.current;
    if (push) {
      await (await reg.pushManager.getSubscription())?.unsubscribe();
      setPush(false);
      return;
    }
    if (!publicKey)
      throw Error("The server needs Web Push keys to send alerts.");
    if (Notification.permission === "denied")
      throw Error("Allow notifications for this site in browser settings.");
    let sub;
    try {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: Uint8Array.from(
          atob(publicKey.replace(/-/g, "+").replace(/_/g, "/")),
          (c) => c.charCodeAt(0),
        ),
      });
    } catch {
      throw Error(
        "Push registration failed. Allow notifications and use a regular browser window. On iPhone, open from the Home Screen.",
      );
    }
    try {
      await call(room + "push", sub.toJSON(), token);
      setPush(true);
    } catch (e) {
      await sub.unsubscribe();
      throw e;
    }
  }
  useEffect(() => {
    if (embedded) return;
    for (const [key, selector] of [
      ["askFocus", "#ask input"],
      ["wicketFocus", "#wicketControl"],
    ])
      if (sessionStorage.getItem(key)) {
        sessionStorage.removeItem(key);
        const el = document.querySelector(selector);
        el?.scrollIntoView({ block: "center" });
        el?.focus();
      }
  }, []);
  const Container = embedded ? "section" : "main";
  return (
    <>
      {!embedded && <Header view="demo" />}
      <Container className="wrap demo">
        {m ? (
          <Stadium
            {...{
              balls,
              status,
              lang,
              language,
              pulse,
              delay,
              recovered,
              chat,
              embedded,
              choice,
              next,
            }}
            disconnect={() => cut.current?.()}
          />
        ) : (
          <h1>India vs Australia · {status}</h1>
        )}
        {error && <p role="alert">{error}</p>}
        {!token && <p>Sign in to predict, chat and enable wicket alerts.</p>}
        <div className="arena">
          <div>
            <section id="ask">
              <h2>Ask the match</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  ask(e.target.question.value);
                }}
              >
                <input
                  required
                  maxLength={240}
                  name="question"
                  aria-label="Question"
                  placeholder="Who is the top scorer?"
                />
                <button>Ask</button>
                {Speech && (
                  <button type="button" onClick={mic} disabled={listening}>
                    {listening ? "Listening…" : "Voice"}
                  </button>
                )}
              </form>
              {cloud && window.MediaRecorder && (
                <>
                  <button disabled={!token} onClick={() => run(whisper)}>
                    {recording ? "Stop recording" : "Ask with Whisper"}
                  </button>
                  <small>
                    {token
                      ? "Records up to 6 seconds and sends audio to Groq for transcription."
                      : "Sign in for Groq voice transcription."}
                  </small>
                </>
              )}
              <p role="status">{answer}</p>
            </section>
            <section>
              <h2>Ball by ball</h2>
              <button
                id="wicketControl"
                disabled={!token && !push}
                onClick={() => run(alerts)}
              >
                {push ? "Disable" : "Enable"} wicket alerts
              </button>
              {!m && <p>Waiting for the first delivery…</p>}
              <div className="scroll" tabIndex={0} aria-label="Deliveries">
                {balls
                  .slice()
                  .reverse()
                  .map((x) => (
                    <p data-ball={x.seq} key={x.seq}>
                      <strong>
                        {x.overs} · {x.score}/{x.wickets}
                      </strong>{" "}
                      {line(x, lang)}
                    </p>
                  ))}
              </div>
            </section>
            {summary && (
              <section>
                <h2>Innings {summary.innings} recap</h2>
                <Turning innings={summary.innings} />
                {summary.highlights.map((x) => (
                  <p key={x}>{x}</p>
                ))}
              </section>
            )}
          </div>
          <div>
            {next && (
              <section id="play">
                <h2>Predict over {next.over}</h2>
                <p>
                  Innings {next.innings} · 10 points for a hit, 3 for the
                  adjacent bucket.
                </p>
                {["0-5", "6-10", "11+"].map((bucket) => (
                  <button
                    key={bucket}
                    disabled={!token || !!choice || status !== "Live"}
                    onClick={() =>
                      run(async () => {
                        await call(
                          room + "predictions",
                          { ...next, bucket },
                          token,
                        );
                        selected({ key, bucket });
                        remember("demoPick/" + key, bucket);
                      })
                    }
                  >
                    {bucket}
                  </button>
                ))}
                {choice && <p role="status">Your pick · {choice}</p>}
              </section>
            )}
            <section id="chat">
              <h2>Fan chat</h2>
              <div className="controls">
                {["🔥", "👏", "💚", "😮"].map((text) => (
                  <button
                    key={text}
                    disabled={!token}
                    onClick={() =>
                      run(() => call(room + "chat", { text }, token))
                    }
                  >
                    {text}
                  </button>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const input = e.target.message;
                  run(async () => {
                    await call(room + "chat", { text: input.value }, token);
                    input.value = "";
                  });
                }}
              >
                <input
                  required
                  disabled={!token}
                  name="message"
                  aria-label="Message"
                  maxLength={300}
                  placeholder="Join the conversation"
                />
                <button disabled={!token}>Send</button>
              </form>
              <div className="scroll" role="log" tabIndex={0}>
                {!chat.length
                  ? "No messages yet."
                  : chat
                      .slice()
                      .reverse()
                      .map((x, i) => (
                        <p key={x.stamp + "-" + i}>
                          <strong>{x.name}</strong> {x.text}
                        </p>
                      ))}
              </div>
            </section>
            <section>
              <h2>Leaderboard</h2>
              {token && (
                <Awards
                  key={token}
                  token={token}
                  over={m?.innings + "-" + m?.over + "-" + m?.closed}
                />
              )}
              {board.length ? (
                <ol>
                  {board.map((x, i) => (
                    <li key={i}>
                      {x.name} · {x.points} pts{" "}
                      {moves[i] ? (
                        <strong key={x.points} className="movement">
                          {moves[i] > 0 ? "↑" : "↓"}
                          {Math.abs(moves[i])}
                        </strong>
                      ) : null}
                    </li>
                  ))}
                </ol>
              ) : (
                "Scores appear after an over ends."
              )}
            </section>
          </div>
        </div>
      </Container>
    </>
  );
}
