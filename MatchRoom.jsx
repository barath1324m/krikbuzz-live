import React, { useState, useEffect, useContext, useRef } from "react";
import { Mic, Volume2, Bell, Send, X } from "lucide-react";
export const Session = React.createContext(null);

export async function call(url, data, token) {
  const r = await fetch((import.meta.env.VITE_API_ORIGIN || "") + url, {
    method: data ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: data ? JSON.stringify(data) : undefined,
  });
  if (!r.ok)
    throw Error(
      {
        400: "Check the details and try again.",
        401: "Please sign in again.",
        409: "Already registered, picked or locked.",
        422: "Message blocked by moderation.",
        429: "Too many messages. Wait a few seconds.",
      }[r.status] || "Temporarily unavailable. Try again.",
    );
  return r.json();
}
export function Account() {
  const { user, save } = useContext(Session);
  const dialog = useRef();
  const [signup, toggle] = useState(false),
    [error, warn] = useState("");
  return (
    <>
      <button className="primary" onClick={() => dialog.current.showModal()}>
        {user?.user.name || "Sign in"}
      </button>
      <dialog ref={dialog} aria-label="Account">
        <button
          className="close"
          onClick={() => dialog.current.close()}
          aria-label="Close account"
        >
          <X />
        </button>
        {user ? (
          <>
            <h2>{user.user.name}</h2>
            <button
              onClick={() => {
                call("/api/auth/logout", {}, user.token).catch(() => {});
                save(null);
                dialog.current.close();
              }}
            >
              Sign out
            </button>
          </>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.target;
              try {
                save(
                  await call(
                    "/api/auth/" + (signup ? "signup" : "login"),
                    Object.fromEntries(new FormData(form)),
                  ),
                );
                warn("");
                dialog.current.close();
              } catch (err) {
                warn(err.message);
              }
            }}
          >
            <h2>{signup ? "Create account" : "Sign in"}</h2>
            {signup && (
              <input
                name="name"
                required
                placeholder="Display name"
                maxLength={40}
              />
            )}
            <input name="email" type="email" required placeholder="Email" />
            <input
              name="password"
              type="password"
              required
              minLength={8}
              placeholder="Password (8+ characters)"
            />
            <button className="primary">Continue</button>
            <button
              type="button"
              onClick={() => {
                toggle(!signup);
                warn("");
              }}
            >
              {signup ? "Sign in instead" : "Create account"}
            </button>
            <p role="alert">{error}</p>
          </form>
        )}
      </dialog>
    </>
  );
}
export function rate(i) {
  return i?.balls > 0 ? ((i.runs * i.perOver) / i.balls).toFixed(2) : "–";
}
export function outcome(b) {
  return b.wicket ? "W" : b.extra ? b.runs + " " + b.extra : String(b.runs);
}
export function BallFeed({ balls }) {
  return balls.length ? (
    <div className="deliveryList">
      {balls.map((b) => (
        <div className="delivery" key={b.id}>
          <small>{b.over}</small>
          <b className={"chip c" + outcome(b).split(" ")[0]}>
            {outcome(b).split(" ")[0]}
          </b>
          <div>
            {b.bowler || "Bowler"} to {b.batter || "batter"}
            <small>
              {b.wicket ? "Wicket · " : ""}
              {b.runs} run{b.runs === 1 ? "" : "s"} {b.extra}
            </small>
          </div>
        </div>
      ))}
    </div>
  ) : (
    <p>Ball-by-ball data is unavailable for this innings.</p>
  );
}
export function Alerts({ card }) {
  const [sound, voice] = useState(false),
    [notify, bell] = useState(false),
    [error, warn] = useState("");
  const prev = useRef(card.recent[0]?.id);
  useEffect(() => {
    const b = card.recent[0];
    if (!b || prev.current === b.id) return;
    const old = prev.current;
    prev.current = b.id;
    if (!old) return;
    const text =
      (b.bowler || "Bowler") +
      " to " +
      (b.batter || "batter") +
      ", " +
      (b.wicket ? "wicket" : b.runs + " runs");
    if (sound && window.speechSynthesis)
      speechSynthesis.speak(new SpeechSynthesisUtterance(text));
    if (
      notify &&
      card.recent
        .slice(
          0,
          card.recent.findIndex((v) => v.id === old) === -1
            ? 1
            : card.recent.findIndex((v) => v.id === old),
        )
        .some((v) => v.wicket)
    )
      navigator.serviceWorker.ready.then((r) =>
        r.showNotification("Wicket!", { body: card.status }),
      );
  }, [card]);
  return (
    <>
      <div className="row">
        <button aria-pressed={sound} onClick={() => voice(!sound)}>
          <Volume2 />
          Read latest
        </button>
        <button
          aria-pressed={notify}
          onClick={async () => {
            if (notify) return bell(false);
            if (
              window.Notification &&
              navigator.serviceWorker &&
              (await Notification.requestPermission()) === "granted"
            )
              bell(true);
            else warn("Enable notifications on HTTPS or localhost.");
          }}
        >
          <Bell />
          Wickets
        </button>
      </div>
      <small>{error}</small>
    </>
  );
}
function answer(q, i, card) {
  const top = i?.bat.filter((b) => b[1] != null).sort((a, b) => b[1] - a[1])[0];
  const best = i?.bowl.slice().sort((a, b) => b[4] - a[4])[0];
  if (/toss/i.test(q) && card.toss) return card.toss + " won the toss.";
  if (/player of the match/i.test(q) && card.player) return card.player;
  if (/top scorer|most runs|highest scorer/i.test(q) && top)
    return top[0] + " leads this innings with " + top[1] + " runs.";
  if (/most wickets|best bowler/i.test(q) && best)
    return best[0] + " has " + best[4] + " wickets.";
  if (/run rate/i.test(q) && i?.balls) return rate(i) + " runs per over.";
  if (/target/i.test(q) && i?.target) return "Target " + i.target;
  if (/top scorer|most runs|highest scorer|best bowler|most wickets/i.test(q))
    return "Player figures are unavailable for this innings.";
  if (/score|wickets/i.test(q) && i)
    return (
      i.team + " " + i.runs + "/" + i.wickets + " after " + i.overs + " overs."
    );
  return "I can’t answer that from this scorecard.";
}
export function FanPanel({ card, path, tab, i }) {
  const { user, save } = useContext(Session);
  const [messages, set] = useState([]),
    [board, rank] = useState(null),
    [error, warn] = useState(""),
    [reply, respond] = useState("");
  const base = "/api/cricket/fans/" + path + "/";
  const token = user?.token;
  const speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  useEffect(() => {
    let stop = false,
      timer;
    async function load() {
      if (tab === "Ask the match") return;
      try {
        const data = await call(
          base + (tab === "Fan chat" ? "chat" : "board"),
          null,
          token,
        );
        if (!stop) {
          if (tab === "Fan chat") set(data);
          else rank(data);
        }
      } catch (e) {
        if (!stop) warn(e.message);
      }
      if (!stop) timer = setTimeout(load, tab === "Fan chat" ? 3000 : 20000);
    }
    load();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [
    tab,
    token,
    base,
    i?.number,
    tab === "Predictions"
      ? Math.floor((i?.balls || 0) / (i?.perOver || 6))
      : null,
  ]);
  function ask(q) {
    respond(answer(q, i, card));
  }
  const auth =
    (!user || error.includes("sign in")) && tab !== "Ask the match" ? (
      <div className="row">
        <p>Sign in to participate</p>
        {user ? (
          <button onClick={() => save(null)}>Reset session</button>
        ) : (
          <Account />
        )}
      </div>
    ) : null;
  return (
    <div className="fanPanel">
      {auth}
      {tab === "Predictions" ? (
        <>
          <h3>Predict the over</h3>
          {board?.next ? (
            <>
              <p>Over {board.next} · Correct +10 · Adjacent +3</p>
              <div className="options">
                {["0-5", "6-10", "11+"].map((bucket) => (
                  <button
                    key={bucket}
                    disabled={!token || !!board.choice}
                    aria-pressed={board.choice === bucket}
                    onClick={async () => {
                      try {
                        await call(
                          base + "predictions",
                          { innings: board.innings, over: board.next, bucket },
                          token,
                        );
                        rank({ ...board, choice: bucket });
                        warn("");
                      } catch (e) {
                        warn(e.message);
                      }
                    }}
                  >
                    {bucket}
                  </button>
                ))}
              </div>
              <small>
                Picks lock when the feed reports the first delivery.
              </small>
            </>
          ) : (
            <p>
              {board
                ? "No upcoming over available for predictions."
                : "Checking the next over…"}
            </p>
          )}
          <h3>Leaderboard</h3>
          {token && board && (
            <p>
              Best streak · {board.best || 0}{" "}
              {board.best >= 5
                ? "🔥 Hot streak"
                : board.best >= 2
                  ? "🏅 Perfect Predictor"
                  : ""}{" "}
              {board.leader ? "🏆 Match leader" : ""}
            </p>
          )}
          {board?.leaders.length ? (
            board.leaders.map((p, k) => (
              <div className="row rank" key={k}>
                #{k + 1} {p.name}
                <div className="grow" />
                {p.points} pts
              </div>
            ))
          ) : (
            <p>No scored predictions yet.</p>
          )}
        </>
      ) : tab === "Fan chat" ? (
        <>
          <div className="row">
            {["🔥", "👏", "💚", "😮"].map((text) => (
              <button
                disabled={!token}
                key={text}
                onClick={async () => {
                  try {
                    await call(base + "chat", { text }, token);
                    set(await call(base + "chat"));
                    warn("");
                  } catch (e) {
                    warn(e.message);
                  }
                }}
              >
                {text}
              </button>
            ))}
          </div>
          <div className="matchChat" role="log">
            {messages.length ? (
              messages
                .slice()
                .reverse()
                .map((m, k) => (
                  <p key={k}>
                    <strong>{m.name}</strong>{" "}
                    <span
                      className={
                        k === 0 && ["🔥", "👏", "💚", "😮"].includes(m.text)
                          ? "fanReaction"
                          : ""
                      }
                    >
                      {m.text}
                    </span>
                  </p>
                ))
            ) : (
              <p>Start the conversation.</p>
            )}
          </div>
          <form
            className="composer"
            onSubmit={async (e) => {
              e.preventDefault();
              const input = e.target.elements.message;
              try {
                await call(base + "chat", { text: input.value }, token);
                input.value = "";
                set(await call(base + "chat"));
                warn("");
              } catch (e) {
                warn(e.message);
              }
            }}
          >
            <input
              name="message"
              required
              maxLength={300}
              placeholder="Send a message"
              disabled={!user}
            />
            <button disabled={!user} aria-label="Send">
              <Send />
            </button>
          </form>
        </>
      ) : (
        <>
          {[
            "Who is the top scorer?",
            "Who has the most wickets?",
            "What is the run rate?",
            "Who won the toss?",
          ].map((q) => (
            <button key={q} onClick={() => ask(q)}>
              {q}
            </button>
          ))}
          <p role="status">{reply}</p>
          <form
            className="composer"
            onSubmit={(e) => {
              e.preventDefault();
              ask(e.target.elements.q.value);
            }}
          >
            <input name="q" required placeholder="Ask about this innings" />
            {speech && (
              <button
                type="button"
                aria-label="Voice question"
                onClick={() => {
                  const r = new speech();
                  r.lang = "en-IN";
                  r.onresult = (e) => ask(e.results[0][0].transcript);
                  r.onerror = () => warn("Voice input unavailable");
                  r.start();
                }}
              >
                <Mic />
              </button>
            )}
            <button aria-label="Ask">
              <Send />
            </button>
          </form>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
