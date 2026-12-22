import React, { useState, useEffect, useRef } from "react";
import {
  Home,
  Radio,
  Target,
  MessagesSquare,
  Sparkles,
  Download,
  Volume2,
  Activity,
  Rewind,
  Trophy,
} from "lucide-react";
import Moment from "./Moment.jsx";
import { Photo } from "./Home.jsx";
import { MatchDay } from "./Fan.jsx";
import { call } from "./MatchRoom.jsx";
const root = "/api/matches/demo/";
const languages = {
  en: ["English", "Wide", "Wicket", "Dot ball", "Single", "Two", "Four", "Six"],
  ta: [
    "தமிழ்",
    "வைடு",
    "விக்கெட்",
    "ரன் இல்லை",
    "ஒரு ரன்",
    "இரண்டு ரன்கள்",
    "நான்கு ரன்கள்",
    "சிக்சர்",
  ],
  hi: ["हिन्दी", "वाइड", "विकेट", "कोई रन नहीं", "एक रन", "दो रन", "चौका", "छक्का"],
  te: [
    "తెలుగు",
    "వైడ్",
    "వికెట్",
    "పరుగు లేదు",
    "ఒక పరుగు",
    "రెండు పరుగులు",
    "ఫోర్",
    "సిక్స్",
  ],
  kn: ["ಕನ್ನಡ", "ವೈಡ್", "ವಿಕೆಟ್", "ರನ್ ಇಲ್ಲ", "ಒಂದು ರನ್", "ಎರಡು ರನ್", "ನಾಲ್ಕು ರನ್", "ಸಿಕ್ಸ್"],
};
export function line(b, lang) {
  return lang === "en"
    ? b.commentary
    : b.bowler +
        " → " +
        b.batter +
        " · " +
        languages[lang][
          b.wide ? 1 : b.wicket ? 2 : { 0: 3, 1: 4, 2: 5, 4: 6, 6: 7 }[b.runs]
        ];
}
const team = (b) => (b.target ? "AUS" : "IND");
const mark = (b) => (b.wide ? "Wd" : b.wicket ? "W" : b.runs);
function result(b) {
  if (!b.target) return b.ended ? "Innings complete" : "Setting the target";
  const need = b.target - b.score;
  return b.ended
    ? need <= 0
      ? "Australia win"
      : need === 1
        ? "Match tied"
        : "India win"
    : need + " needed off " + (120 - b.legal) + " balls";
}
// Normal approximation to the simulator's remaining runs, capped by wickets in hand.
function chance(b) {
  const n = Math.min(120 - b.legal, (10 - b.wickets) * 23);
  const diff = b.target
    ? b.score + (39 / 23) * n - b.target + 0.5
    : b.score - (39 / 23) * b.legal;
  if (b.ended && b.target)
    return b.score >= b.target ? 0 : b.score === b.target - 1 ? 50 : 100;
  const p =
    100 /
    (1 +
      Math.exp(
        (-1.7 * diff) /
          (1.86 * Math.sqrt(Math.max(1, n + (b.target ? 0 : 120)))),
      ));
  return Math.min(99, Math.max(1, Math.round(b.target ? 100 - p : p)));
}
function event(rows, names) {
  const b = rows.at(-1),
    i = names.indexOf(b.batter),
    v = b.totals[i],
    notes = [];
  if (b.ended && b.target) notes.push("🏆 " + result(b));
  if (b.wicket)
    notes.push(
      rows
        .filter((x) => x.bowler === b.bowler)
        .slice(-3)
        .filter((x) => x.wicket).length === 3
        ? "HAT-TRICK"
        : "WICKET",
    );
  if (v >= 100 && v - b.runs < 100 && !b.wide)
    notes.push(b.batter + " · CENTURY");
  else if (v >= 50 && v - b.runs < 50 && !b.wide)
    notes.push(b.batter + " · FIFTY");
  if (b.runs >= 4) notes.push(b.runs === 6 ? "SIX" : "FOUR");
  return notes.join(" · ");
}
function share(b, names) {
  const c = document.createElement("canvas");
  c.width = 1080;
  c.height = 600;
  const g = c.getContext("2d"),
    gradient = g.createLinearGradient(0, 0, 1080, 600);
  gradient.addColorStop(0, "#09162c");
  gradient.addColorStop(1, "#07564e");
  g.fillStyle = gradient;
  g.fillRect(0, 0, 1080, 600);
  function label(s, y, size, color = "white") {
    g.fillStyle = color;
    g.font = "bold " + size + "px system-ui";
    g.fillText(s, 60, y, 950);
  }
  label("KRIKBUZZ   /   T20 DEMO     IND v AUS", 90, 34, "#8fffd0");
  label(
    team(b) + "  " + b.score + "/" + b.wickets + "   (" + b.overs + ")",
    245,
    100,
  );
  label(result(b), 335, 52);
  const top = Math.max(...b.totals);
  label(
    "Leading batter   " + (names[b.totals.indexOf(top)] || "—") + "   " + top,
    445,
    38,
    "#ffd57c",
  );
  label("Ball #" + b.seq + "   •   " + location.host, 540, 29);
  const link = document.createElement("a");
  link.download = "krikbuzz-" + b.seq + ".png";
  link.href = c.toDataURL();
  link.click();
}
function Explore({ rows, names, b }) {
  const [filter, set] = useState("all"),
    [left, L] = useState(0),
    [right, R] = useState(1);
  const shots = rows.filter(
    (x) => x.shotAngle != null && (filter === "all" || x.batter === filter),
  );
  return (
    <details className="explore">
      <summary>Wagon wheel & player comparison</summary>
      <div className="pair">
        {[
          [left, L],
          [right, R],
        ].map(([i, change], j) => (
          <div key={j}>
            <select
              aria-label={"Batter " + (j + 1)}
              value={i}
              onChange={(e) => change(+e.target.value)}
            >
              {names.map((n, k) => (
                <option key={n} value={k}>
                  {n}
                </option>
              ))}
            </select>
            <p>
              {b.totals[i]} ({b.faced[i]}) · SR{" "}
              {b.faced[i] ? ((100 * b.totals[i]) / b.faced[i]).toFixed(1) : "—"}
            </p>
          </div>
        ))}
      </div>
      <select
        aria-label="Show shots for"
        value={filter}
        onChange={(e) => set(e.target.value)}
      >
        <option value="all">All batters</option>
        {names.map((n) => (
          <option key={n}>{n}</option>
        ))}
      </select>
      <svg
        className="wheel"
        viewBox="-105 -105 210 210"
        role="img"
        aria-label={shots.length + " simulated shot directions"}
      >
        <circle r="100" fill="#104638" stroke="#87eac1" />
        <circle r="65" fill="none" stroke="#ffffff66" strokeDasharray="4 4" />
        <rect x="-5" y="-16" width="10" height="32" fill="#d1ae73" />
        {shots.map((x) => (
          <line
            key={x.seq}
            x1="0"
            y1="0"
            x2="0"
            y2={-30 - x.runs * 11}
            transform={"rotate(" + x.shotAngle + ")"}
            stroke={
              x.runs === 6 ? "#ffd279" : x.runs === 4 ? "#6dfadd" : "white"
            }
            strokeWidth="2"
          >
            <title>
              {x.batter} · {x.runs} at {x.overs}
            </title>
          </line>
        ))}
      </svg>
      {shots.length} simulated shots · Gold sixes, mint fours, white singles and
      twos. Directions are random in this demo.
    </details>
  );
}
function Graph({ rows }) {
  const [index, select] = useState(null);
  const data = rows.slice(-30),
    b = data[index] || data.at(-1);
  const points = data.map((x, i) => [
    (i * 300) / Math.max(1, data.length - 1),
    100 - chance(x),
  ]);
  return (
    <details className="explore">
      <summary>Win trend & momentum</summary>
      <svg
        viewBox="0 0 300 106"
        className="trend"
        role="img"
        aria-label="Estimated India win chance over recent deliveries"
      >
        <path d="M0 50H300" stroke="#ffffff55" strokeDasharray="4 3" />
        <polyline
          points={points.join(" ")}
          stroke="#77f5ce"
          strokeWidth="3"
          fill="none"
        />
        {data.map((x, i) => (
          <circle
            key={x.seq}
            cx={points[i][0]}
            cy={points[i][1]}
            r={x === b ? 5 : 2}
            fill={x.wicket ? "#ff8494" : "white"}
          />
        ))}
      </svg>
      <input
        type="range"
        aria-label="Explore trend"
        min="0"
        max={data.length - 1}
        value={data.indexOf(b)}
        onChange={(e) => select(+e.target.value)}
      />
      <p>
        #{b.seq} · IND {chance(b)}% · {b.score}/{b.wickets} at {b.overs}
      </p>
      <div className="bars">
        {data.map((x) => (
          <i
            key={x.seq}
            title={x.overs + " · " + mark(x)}
            style={{
              height: x.wicket ? 36 : 5 + x.runs * 5,
              background: x.wicket ? "#ff8494" : "#68eec5",
            }}
          />
        ))}
      </div>
      Last {data.length} deliveries · taller bars mean more runs, red marks
      wickets. Estimates use the demo scoring distribution and balls left. First
      innings compares with par.
    </details>
  );
}
export function cheer(ctx) {
  if (!ctx) return;
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate),
    samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++)
    samples[i] =
      (Math.random() - 0.5) * Math.sin((i / samples.length) * Math.PI) * 0.26;
  const noise = ctx.createBufferSource(),
    filter = ctx.createBiquadFilter();
  filter.frequency.value = 880;
  noise.buffer = buffer;
  noise.connect(filter).connect(ctx.destination);
  noise.start();
}
export function Stadium({
  balls,
  status,
  lang,
  language,
  pulse,
  delay,
  recovered,
  disconnect,
  chat,
  embedded,
  choice,
  next,
}) {
  const live = balls.at(-1),
    [snapshot, freeze] = useState(null),
    [at, seek] = useState(0),
    [playing, play] = useState(false);
  const stream = snapshot || balls,
    b = snapshot ? stream[at] : live;
  const rows = stream.filter((x) => x.innings === b.innings && x.seq <= b.seq);
  const names = pulse?.teams?.[b.target ? 1 : 0] || [];
  const [sound, audio] = useState(false),
    [voice, speak] = useState(false),
    [buzz, vibrate] = useState(false),
    [notice, tell] = useState(""),
    [motion, animate] = useState(
      !matchMedia("(prefers-reduced-motion: reduce)").matches,
    );
  const ctx = useRef(),
    prev = useRef(live.seq),
    [flash, show] = useState("");
  const latest = chat.at(-1),
    [emoji, float] = useState(""),
    seen = useRef(null);
  useEffect(() => {
    if (!playing) return;
    if (at >= stream.length - 1) {
      play(false);
      return;
    }
    const t = setTimeout(() => seek(at + 1), 1200);
    return () => clearTimeout(t);
  }, [playing, at]);
  useEffect(() => {
    if (!latest) return;
    float("");
    if (
      latest.liveReaction &&
      seen.current !== latest.stamp &&
      ["🔥", "👏", "💚", "😮"].includes(latest.text)
    )
      float(latest.text);
    seen.current = latest.stamp;
    const t = setTimeout(() => float(""), 1600);
    return () => clearTimeout(t);
  }, [latest?.stamp]);
  useEffect(
    () => () => {
      ctx.current?.close();
      window.speechSynthesis?.cancel();
    },
    [],
  );
  useEffect(() => {
    const fresh = prev.current + 1 === live.seq;
    if (snapshot) {
      prev.current = live.seq;
      show(playing ? event(rows, names) : "");
      const timer = setTimeout(() => show(""), 1100);
      return () => clearTimeout(timer);
    }
    prev.current = live.seq;
    show("");
    if (!fresh || snapshot || status !== "Live" || document.hidden) return;
    const label = event(rows, names);
    if (label) {
      show(label);
      if (sound) cheer(ctx.current);
      if (buzz) navigator.vibrate?.(90);
    }
    if (voice) {
      const speech = window.speechSynthesis,
        voices = speech.getVoices(),
        v = voices.find((x) => x.lang.toLowerCase().startsWith(lang));
      if (!v && lang !== "en") {
        tell(
          "No voice installed for this language. Text commentary is available.",
        );
        const clear = setTimeout(() => show(""), 1850);
        return () => clearTimeout(clear);
      }
      speech.cancel();
      const u = new SpeechSynthesisUtterance(
        lang === "en"
          ? live.batter +
              " " +
              (live.wicket ? "out" : live.wide ? "wide" : live.runs + " runs")
          : line(live, lang).split(" · ").at(-1),
      );
      u.lang = lang + "-IN";
      if (v) u.voice = v;
      u.rate = 1.15;
      u.onerror = (e) => {
        if (!["canceled", "interrupted"].includes(e.error))
          tell("Speech unavailable on this device.");
      };
      speech.speak(u);
    }
    const t = setTimeout(() => show(""), 1850);
    return () => clearTimeout(t);
  }, [snapshot ? b.seq : live.seq, snapshot]);
  const p = chance(b),
    first = stream.find((x) => x.innings === b.innings - 1 && x.ended);
  return (
    <>
      <MatchDay
        game={{ ...live, id: "demo" }}
        text={
          "Krikbuzz demo · " +
          team(b) +
          " " +
          b.score +
          "/" +
          b.wickets +
          " (" +
          b.overs +
          " ov)"
        }
        extra={
          <button
            onClick={() => document.getElementById("play")?.scrollIntoView()}
          >
            Predict
          </button>
        }
      />
      <div className="mini" id="live">
        <i />
        {status} · {team(live)} {live.score}/{live.wickets} ({live.overs}){" "}
        <em>{live.target ? result(live) : "RR " + live.runRate}</em>
      </div>
      <div
        className={
          "pitch " + (b.target ? "gold " : "") + (motion ? "motion" : "")
        }
      >
        <div className="between">
          <div>
            <div className="eyebrow">
              T20 DEMO　/　
              {snapshot ? "REPLAY" : "INNINGS " + (b.target ? 2 : 1)}
            </div>
            <h1 className="matchNames">
              <Photo name="India" />
              India vs Australia
              <Photo name="Australia" />
            </h1>
          </div>
          <button
            title="Download share card"
            aria-label="Download share card"
            onClick={() => share(b, names)}
          >
            <Download />
          </button>
        </div>
        <div className="between">
          <h2 aria-live="polite" data-seq={b.seq} key={b.seq}>
            {team(b)} {b.score}/{b.wickets} <small>({b.overs} ov)</small>
          </h2>
          <b>
            {b.target
              ? "IND " + (b.target - 1) + (first ? "/" + first.wickets : "")
              : "AUS · Yet to bat"}
          </b>
        </div>
        <div className={b.legal >= 114 && !b.ended ? "pressure" : "chase"}>
          {result(b)}
          {b.legal >= 114 && !b.ended ? " · " + (120 - b.legal) + " left" : ""}
        </div>
        <p>
          Run rate {b.runRate}{" "}
          {b.target && !b.ended
            ? " · Target " +
              b.target +
              " · Required " +
              (((b.target - b.score) * 6) / (120 - b.legal)).toFixed(2)
            : ""}{" "}
          · Ball #{b.seq}
        </p>
        <div className="between">
          <strong>IND {p}%</strong> <small>WIN ESTIMATE</small>{" "}
          <b>AUS {100 - p}%</b>
        </div>
        <div className="meter">
          <div style={{ width: p + "%" }} />
        </div>
        <div className="between">
          <div className="dots">
            {rows.slice(-6).map((x) => (
              <b key={x.seq} data-run={mark(x)}>
                {mark(x)}
              </b>
            ))}
          </div>
          <small>LAST SIX</small>
        </div>
        {!b.ended && names.length > 0 && (
          <div className="pair">
            {[b.striker, b.partner].map((i) => (
              <div key={i}>
                {names[i]}
                {i === b.striker ? "*" : ""}{" "}
                <strong>
                  {b.totals[i]} ({b.faced[i]})
                </strong>
                {b.totals[i] >= 30 && b.totals[i] >= 1.5 * b.faced[i]
                  ? " 🔥"
                  : ""}
              </div>
            ))}
          </div>
        )}
        <p key={"line" + b.seq} className="ticker">
          {line(b, lang)}
        </p>
        {next && !snapshot && (
          <div className="pickClock">
            {choice
              ? "Locked in · " + choice
              : "Predict over " +
                next.over +
                " · " +
                (live.closed
                  ? "Locks next delivery"
                  : 6 - (live.legal % 6) + " legal balls to over end")}
          </div>
        )}
        <Moment
          key={"effect" + b.seq}
          label={flash}
          ball={b}
          fast={!!snapshot}
        />
        {emoji && (
          <div className="float" key={latest.stamp}>
            {emoji}
          </div>
        )}
      </div>
      <section className="tools">
        <div className="controls">
          <select
            aria-label="Commentary language"
            value={lang}
            onChange={(e) => {
              language(e.target.value);
              tell("");
              window.speechSynthesis?.cancel();
            }}
          >
            {Object.entries(languages).map(([k, v]) => (
              <option key={k} value={k}>
                {v[0]}
              </option>
            ))}
          </select>
          <button
            disabled={!window.speechSynthesis}
            aria-pressed={voice}
            onClick={() => {
              speak(!voice);
              tell("");
              window.speechSynthesis?.cancel();
            }}
          >
            <Volume2 />
            Listen
          </button>
          <button
            onClick={() => {
              play(false);
              freeze(snapshot ? null : balls);
              seek(Math.max(0, balls.length - 7));
            }}
          >
            <Rewind />
            {snapshot ? "Return live" : "Replay"}
          </button>
        </div>
        {notice && <p role="status">{notice}</p>}
        {snapshot && (
          <>
            <input
              aria-label="Replay delivery"
              type="range"
              min="0"
              max={stream.length - 1}
              value={at}
              onChange={(e) => {
                play(false);
                seek(+e.target.value);
              }}
            />
            <div className="controls">
              <button disabled={!at} onClick={() => seek(at - 1)}>
                Previous
              </button>
              <button
                onClick={() => {
                  if (at === stream.length - 1) seek(0);
                  play(!playing);
                }}
              >
                {playing ? "Pause" : "Play"}
              </button>
              <button
                disabled={at === stream.length - 1}
                onClick={() => seek(at + 1)}
              >
                Next
              </button>
              Live feed continues below
            </div>
          </>
        )}
        <Graph rows={rows} key={b.innings} />
        {!!names.length && (
          <Explore key={"wheel" + b.innings} rows={rows} names={names} b={b} />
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
        </details>
        <details className="explore">
          <summary>
            <Activity size={16} /> Live reliability
          </summary>
          <p>
            {status} · #{live.seq} · {pulse?.fans ?? "—"} connections ·{" "}
            {delay == null ? "Measuring…" : "≈ " + delay + " ms delivery"}
          </p>
          <p>
            Recovered {recovered} balls on last reconnect. Latency uses server
            clock sampling and excludes replay.
          </p>
          <button disabled={status !== "Live"} onClick={disconnect}>
            Disconnect for 7 seconds
          </button>
        </details>
      </section>
      {!embedded && (
        <div className="dock">
          {[
            [Home, "Home", "home"],
            [Radio, "Live", "live"],
            [Target, "Predict", "play"],
            [MessagesSquare, "Chat", "chat"],
            [Sparkles, "Ask AI", "ask"],
          ].map(([Icon, label, id]) => (
            <button
              key={id}
              onClick={() =>
                id === "home"
                  ? (location.hash = "home")
                  : id === "live"
                    ? document.querySelector(".demo")?.scrollIntoView()
                    : document.getElementById(id)?.scrollIntoView()
              }
            >
              <Icon />
              {label}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
export function Awards({ token, over }) {
  const [stats, save] = useState();
  useEffect(() => {
    let active = true;
    call(root + "awards", null, token)
      .then((x) => active && save(x))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [token, over]);
  if (!stats) return null;
  return (
    <details className="explore">
      <summary>
        <Trophy size={16} /> Achievements · {stats.streak} in a row
      </summary>
      <p>
        {stats.hits} exact picks · Personal best {stats.best}
      </p>
      {[
        [stats.best >= 2, "Perfect Predictor · 2 consecutive hits"],
        [stats.best >= 5, "Hot streak · 5 consecutive hits"],
        [stats.first, "Cricket Genius · current joint or sole leader"],
        [stats.wins, "Fan of the Match · " + stats.wins + " match wins"],
      ].map(([on, name]) => (
        <p key={name}>
          {on ? "🏅" : "○"} {name}
        </p>
      ))}
    </details>
  );
}
export function Turning({ innings }) {
  const [turn, set] = useState();
  useEffect(() => {
    let active = true;
    call(root + "turn")
      .then((x) => active && set(x))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [innings]);
  return turn?.innings === innings ? (
    <p>
      <strong>{turn.ai ? "AI turning point" : "Key delivery"}</strong> ·{" "}
      {turn.text}
    </p>
  ) : null;
}
