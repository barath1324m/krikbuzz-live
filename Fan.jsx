import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  House,
  Radio,
  Trophy,
  CalendarDays,
  UserRound,
  Sparkles,
  Maximize2,
  Minimize2,
  Pin,
  Share2,
  X,
  Sun,
  Moon,
  WifiOff,
  Download,
  Star,
  Timer,
} from "lucide-react";
import { Session, call } from "./MatchRoom.jsx";
import { Header, Photo, read } from "./Home.jsx";

export const Fan = createContext({});
const clubs = {
  KB: ["Krikbuzz", "#bdff53", "#113e47"],
  CSK: ["Chennai Super Kings", "#ffda45", "#14468d"],
  RCB: ["Royal Challengers Bengaluru", "#ff9c97", "#8b102b"],
  MI: ["Mumbai Indians", "#ffd773", "#0049a4"],
  KKR: ["Kolkata Knight Riders", "#efc673", "#502985"],
  SRH: ["Sunrisers Hyderabad", "#ffab52", "#923707"],
  GT: ["Gujarat Titans", "#f2d8a3", "#163864"],
  RR: ["Rajasthan Royals", "#ff9ed6", "#353390"],
  DC: ["Delhi Capitals", "#80cfff", "#9d1934"],
  PBKS: ["Punjab Kings", "#ffc7ca", "#aa1a30"],
  LSG: ["Lucknow Super Giants", "#87e6ff", "#175dc2"],
};
const defaults = {
  club: "KB",
  avatar: "🏏",
  players: [],
  lang: "en",
  light: false,
  still: false,
  notifications: true,
};
let installEvent;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installEvent = e;
});
const links = [
  [House, "Home", "home"],
  [Radio, "Live", "live"],
  [Trophy, "IPL", "ipl"],
  [CalendarDays, "Schedule", "schedule"],
  [UserRound, "Profile", "profile"],
];
export function Frame({ view, children }) {
  const { user } = useContext(Session);
  const key = "fanPrefs/" + (user?.user.email || "guest");
  const [saved, set] = useState(() => read("fanProfiles", {})),
    [pin, update] = useState(() => read("pin", null)),
    [online, net] = useState(navigator.onLine);
  const prefs = { ...defaults, ...saved[key] };
  function change(data) {
    set((old) => ({ ...old, [key]: { ...old[key], ...data } }));
  }
  useEffect(() => {
    try {
      localStorage.setItem("fanProfiles", JSON.stringify(saved));
    } catch {}
  }, [saved]);
  function follow(m) {
    update(m);
    try {
      localStorage.setItem("pin", JSON.stringify(m));
    } catch {}
  }
  useEffect(() => {
    const body = document.body,
      club = clubs[prefs.club] || clubs.KB;
    body.style.setProperty("--accent", club[1]);
    body.style.setProperty("--club", club[2]);
    body.classList.toggle("daylight", prefs.light);
    body.classList.toggle("still", prefs.still);
  }, [prefs.club, prefs.light, prefs.still]);
  useEffect(() => {
    const network = () => net(navigator.onLine);
    function keys(e) {
      if (
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        e.repeat ||
        e.target.closest("input,textarea,select,[contenteditable]") ||
        document.querySelector("dialog[open],.immersive")
      )
        return;
      const route = {
        h: "home",
        l: "live",
        d: "demo",
        p: "profile",
        s: "schedule",
        i: "ipl",
      }[e.key.toLowerCase()];
      if (route) location.hash = route;
      if (e.key === "/") {
        const box = document.querySelector(
          "input[type=search],input[name=question]",
        );
        if (box) {
          e.preventDefault();
          box.focus();
        }
      }
    }
    window.addEventListener("online", network);
    window.addEventListener("offline", network);
    window.addEventListener("keydown", keys);
    return () => {
      window.removeEventListener("online", network);
      window.removeEventListener("offline", network);
      window.removeEventListener("keydown", keys);
    };
  }, []);
  return (
    <Fan.Provider value={{ prefs, change, pin, follow }}>
      {!online && (
        <div className="offlineBar">
          <WifiOff size={20} /> Krikbuzz offline · Showing saved data{" "}
          <a href="#saved">Saved</a>
        </div>
      )}
      {view === "profile" ? <Profile key={key} /> : children}
      {view !== "demo" && (
        <div className="fanNav" role="navigation" aria-label="Main pages">
          {links.map(([Icon, name, id]) => (
            <a
              key={id}
              aria-current={view === id ? "page" : undefined}
              href={"#" + id}
            >
              <Icon />
              {name}
            </a>
          ))}
        </div>
      )}
      {pin && !(view === "demo" && pin.id === "demo") && view !== "follow" && (
        <Mini key={pin.id} pin={pin} close={() => follow(null)} />
      )}
      <button
        className="aiBubble"
        aria-label="Open match assistant"
        onClick={() => {
          if (view === "demo" || document.querySelector("#ask input"))
            document.querySelector("#ask input")?.focus();
          else {
            sessionStorage.setItem("askFocus", "1");
            location.hash = "demo";
          }
        }}
      >
        <Sparkles size={21} />
      </button>
    </Fan.Provider>
  );
}
function Mini({ pin, close }) {
  const [score, show] = useState(pin),
    [stale, mark] = useState(false);
  useEffect(() => {
    let stopped = false,
      timer;
    async function check() {
      try {
        const data =
          pin.id === "demo"
            ? (await call("/api/matches")).matches[0].score
            : pin.card
              ? await fetch("/api/cricket/card/" + pin.card).then((r) =>
                  r.json(),
                )
              : (await call("/api/scores")).matches.find(
                  (x) => x.id === pin.id,
                );
        if (!data || data.error) throw Error();
        if (!stopped) {
          show(data);
          mark(false);
        }
      } catch {
        if (!stopped) mark(true);
      }
      if (!stopped) timer = setTimeout(check, pin.id === "demo" ? 2400 : 30000);
    }
    if (!pin.finished) check();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [pin]);
  return (
    <div className="scorePin">
      <a href={pin.id === "demo" ? "#demo" : "#follow"}>
        <small>
          {stale
            ? "Last saved"
            : pin.id === "demo"
              ? "Live demo"
              : score.finished
                ? "Result"
                : "Delayed score"}
        </small>
        {pin.id === "demo"
          ? (score.target ? "AUS" : "IND") +
            " " +
            score.score +
            "/" +
            score.wickets +
            " (" +
            score.overs +
            ")"
          : (score.scores || score.teams || pin.teams)
              .map((t) => (t.short || t.name) + " " + (t.score || "–"))
              .join(" · ")}
      </a>
      <button aria-label="Unpin score" onClick={close}>
        <X />
      </button>
    </div>
  );
}
function Profile() {
  const { prefs: p, change } = useContext(Fan),
    { user } = useContext(Session);
  const [stats, save] = useState(),
    [hint, tell] = useState(""),
    [name, enter] = useState("");
  useEffect(() => {
    if (!user) return;
    let done = false;
    const refresh = () =>
      call("/api/matches/demo/awards", null, user.token)
        .then((x) => {
          if (!done) save(x);
        })
        .catch(() => {
          if (!done) save({ error: true });
        });
    refresh();
    const t = setInterval(refresh, 20000);
    return () => {
      done = true;
      clearInterval(t);
    };
  }, [user]);
  return (
    <>
      <Header view="profile" />
      <main className="wrap profilePage">
        <section className="fanHero">
          <div className="ava">{p.avatar}</div>
          <div>
            <small>FAN PROFILE　/　{p.club}</small>
            <h1>{user?.user.name || "Guest fan"}</h1>
            {clubs[p.club][0]} · Preferences on this device
          </div>
        </section>
        <div className="fanGrid">
          <section className="panel">
            <h2>My team</h2>
            <div className="clubGrid">
              {Object.entries(clubs).map(([code, [name, fg, bg]]) => (
                <button
                  key={code}
                  aria-label={name}
                  title={name}
                  aria-pressed={p.club === code}
                  style={{ background: bg, color: fg }}
                  onClick={() => change({ club: code })}
                >
                  {code === "KB" ? (
                    <img alt="" src="/ball.svg" width="42" height="42" />
                  ) : (
                    <Photo name={name} />
                  )}{" "}
                  {code}
                </button>
              ))}
            </div>
            <h3>Avatar</h3>
            <div className="fanFlex">
              {["🏏", "🦁", "🐯", "🦅", "⚡", "🏆"].map((x) => (
                <button
                  key={x}
                  aria-pressed={p.avatar === x}
                  onClick={() => change({ avatar: x })}
                >
                  {x}
                </button>
              ))}
            </div>
            <h3>Favourite players</h3>
            <form
              className="fanFlex"
              onSubmit={(e) => {
                e.preventDefault();
                if (name.trim())
                  change({
                    players: [...new Set([...p.players, name.trim()])],
                  });
                enter("");
              }}
            >
              <input
                aria-label="Player name"
                placeholder="Add a player"
                maxLength={64}
                value={name}
                onChange={(e) => enter(e.target.value)}
              />
              <button className="primary">Add</button>
            </form>
            <div className="fanFlex">
              {p.players.map((n) => (
                <button
                  key={n}
                  onClick={() =>
                    change({ players: p.players.filter((v) => v !== n) })
                  }
                >
                  {n}
                  <X />
                </button>
              ))}
            </div>
          </section>
          <section className="panel">
            <h2>Prediction record</h2>
            {!user ? (
              <p>
                Sign in above to see your live demo rank, accuracy and badges.
              </p>
            ) : stats?.error ? (
              <p>Prediction record unavailable. Retrying…</p>
            ) : !stats ? (
              <div className="shimmer" />
            ) : (
              <>
                <div className="fanNumbers">
                  {[
                    [stats.rank ? "#" + stats.rank : "—", "Rank"],
                    [
                      stats.attempts
                        ? Math.round((stats.hits * 100) / stats.attempts) + "%"
                        : "—",
                      "Accuracy",
                    ],
                    [stats.streak, "Streak"],
                  ].map(([v, k]) => (
                    <div key={k}>
                      <strong>{v}</strong>
                      {k}
                    </div>
                  ))}
                </div>
                <p>
                  {stats.hits} exact hits in {stats.attempts} scored demo picks
                </p>
                {[
                  [stats.best >= 2, "Perfect Predictor"],
                  [stats.best >= 5, "Hot streak"],
                  [stats.first, "Cricket Genius"],
                  [stats.wins, "Fan of the Match"],
                ].map(([ok, n]) => (
                  <p key={n}>
                    {ok ? "🏅" : "○"} {n}
                  </p>
                ))}
              </>
            )}
            <a href="#demo">Open live demo →</a>
          </section>
          <section className="panel">
            <h2>Viewing preferences</h2>
            <label>
              Commentary{" "}
              <select
                aria-label="Commentary language"
                value={p.lang}
                onChange={(e) => change({ lang: e.target.value })}
              >
                {Object.entries({
                  en: "English",
                  ta: "தமிழ்",
                  hi: "हिन्दी",
                  te: "తెలుగు",
                  kn: "ಕನ್ನಡ",
                }).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            {[
              ["light", "Light mode"],
              ["still", "Reduce motion"],
              ["notifications", "Allow real-match alert controls"],
            ].map(([k, n]) => (
              <label key={k}>
                {n}
                <input
                  type="checkbox"
                  checked={p[k]}
                  onChange={(e) => change({ [k]: e.target.checked })}
                />
              </label>
            ))}
            <a
              href="#demo"
              onClick={() => sessionStorage.setItem("wicketFocus", "1")}
            >
              Manage demo wicket notifications →
            </a>
          </section>
          <section className="panel">
            <h2>Take Krikbuzz with you</h2>
            <button
              className="primary"
              onClick={async () => {
                if (matchMedia("(display-mode: standalone)").matches)
                  return tell("Already running as an app.");
                if (!installEvent)
                  return tell(
                    "Open the browser menu and choose Install app or Add to Home Screen. On iPhone, use Share → Add to Home Screen.",
                  );
                await installEvent.prompt();
                installEvent = null;
              }}
            >
              <Download />
              Install app
            </button>
            <p role="status">{hint}</p>
            <h3>Keyboard shortcuts</h3>
            <p>
              H Home · L Live · I IPL · S Schedule · D Demo · P Profile · /
              Search or ask · Esc Exit Match Day
            </p>
          </section>
        </div>
      </main>
    </>
  );
}
export function Player({ row, photo }) {
  const dialog = useRef(),
    { prefs, change } = useContext(Fan),
    name = row[0],
    liked = prefs.players.includes(name);
  return (
    <>
      <button className="nameButton" onClick={() => dialog.current.showModal()}>
        {name}
        {liked && <Star size={14} />}
      </button>
      <dialog
        className="playerCard"
        ref={dialog}
        aria-label={name + " innings"}
      >
        <button
          className="close"
          aria-label="Close player"
          onClick={() => dialog.current.close()}
        >
          <X />
        </button>
        <Photo player name={name} path={photo} />
        <h2>{name}</h2>
        <p>{row[6]}</p>
        <div className="fanNumbers">
          {["Runs", "Balls", "4s", "6s", "SR"].map((label, j) => (
            <div key={label}>
              <strong>{row[j + 1] ?? "–"}</strong>
              {label}
            </div>
          ))}
        </div>
        <button
          className="primary"
          aria-pressed={liked}
          onClick={() =>
            change({
              players: liked
                ? prefs.players.filter((x) => x !== name)
                : [...prefs.players, name],
            })
          }
        >
          <Star />
          {liked ? "Remove favourite" : "Favourite"}
        </button>
      </dialog>
    </>
  );
}
export function ThemeButton() {
  const { prefs, change } = useContext(Fan);
  return (
    <button
      className="themeBtn"
      aria-label={prefs.light ? "Dark mode" : "Light mode"}
      onClick={() => change({ light: !prefs.light })}
    >
      {prefs.light ? <Moon /> : <Sun />}
    </button>
  );
}
export function Countdown({ matches }) {
  const [now, set] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => set(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const next = matches
    .filter((x) => x.scheduled && Date.parse(x.start) > now)
    .sort((a, b) => a.start.localeCompare(b.start))[0];
  if (!next) return null;
  const s = Math.ceil((Date.parse(next.start) - now) / 1000);
  return (
    <a href="#schedule" className="nextUp">
      <Timer size={17} /> Up next ·{" "}
      {next.teams.map((t) => t.short || t.name).join(" v ")}
      <b>
        {[Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
          .map((v) => String(v).padStart(2, "0"))
          .join(":")}
      </b>
    </a>
  );
}
export function MatchDay({ game, text, onAsk, extra }) {
  const { pin, follow } = useContext(Fan),
    ref = useRef();
  const [day, toggle] = useState(false),
    [awake, keep] = useState(false),
    [notice, tell] = useState("");
  useEffect(() => {
    if (!day) return;
    const host = ref.current.closest(".demo");
    host.classList.add("immersive");
    const exit = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        toggle(false);
      }
    };
    const screen = () => {
      if (!document.fullscreenElement) toggle(false);
    };
    document.addEventListener("fullscreenchange", screen);
    window.addEventListener("keydown", exit);
    host.requestFullscreen?.().catch(() => {});
    host.scrollTop = 0;
    return () => {
      host.classList.remove("immersive");
      document.removeEventListener("fullscreenchange", screen);
      window.removeEventListener("keydown", exit);
      if (document.fullscreenElement === host)
        document.exitFullscreen().catch(() => {});
    };
  }, [day]);
  useEffect(() => {
    if (!day || !awake) return;
    let lock,
      stop = false;
    async function get() {
      if (!document.hidden)
        try {
          const l = await navigator.wakeLock.request("screen");
          if (stop) l.release();
          else lock = l;
        } catch {
          keep(false);
          tell("Screen wake lock unavailable.");
        }
    }
    get();
    document.addEventListener("visibilitychange", get);
    return () => {
      stop = true;
      document.removeEventListener("visibilitychange", get);
      lock?.release();
    };
  }, [day, awake]);
  return (
    <div ref={ref} className="dayRow">
      <button aria-pressed={day} onClick={() => toggle(!day)}>
        {day ? <Minimize2 /> : <Maximize2 />}
        {day ? "Exit Match Day" : "Match Day"}
      </button>
      <button
        aria-label="Pin score"
        title="Pin score while browsing"
        aria-pressed={pin?.id === game.id}
        onClick={() => follow(pin?.id === game.id ? null : game)}
      >
        <Pin />
      </button>
      <a
        title="Share on WhatsApp"
        aria-label="Share on WhatsApp"
        target="_blank"
        rel="noopener noreferrer"
        href={
          "https://wa.me/?text=" +
          encodeURIComponent(text + " · " + location.href)
        }
      >
        <Share2 />
      </a>
      {onAsk && (
        <button aria-label="Ask about this match" onClick={onAsk}>
          <Sparkles />
        </button>
      )}
      {day && (
        <>
          <button
            disabled={!navigator.wakeLock}
            aria-pressed={awake}
            onClick={() => keep(!awake)}
          >
            Keep awake
          </button>
          {extra}
        </>
      )}
      {notice && <small>{notice}</small>}
    </div>
  );
}
