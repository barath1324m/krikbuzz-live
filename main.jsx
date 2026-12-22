import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";
import Demo from "./Demo.jsx";
import Cricket from "./Cricket.jsx";
import { Session } from "./MatchRoom.jsx";
import "./home.css";
import { Frame } from "./Fan.jsx";
import "./fan.css";

class Recovery extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <main className="wrap recovery">
        <h1>Krikbuzz Live</h1>
        <p>We couldn't load this view.</p>
        <button
          className="primary"
          onClick={() => {
            location.hash = "home";
            location.reload();
          }}
        >
          Reload home
        </button>
      </main>
    ) : (
      this.props.children
    );
  }
}

function Router() {
  const [hash, route] = useState(location.hash);
  const [user, login] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("login") || "null");
    } catch {
      return null;
    }
  });
  useEffect(() => {
    const change = () => {
      route(location.hash);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  function save(value) {
    login(value);
    try {
      localStorage.setItem("login", JSON.stringify(value));
    } catch {}
  }
  return (
    <Session.Provider value={{ user, save }}>
      <Frame view={hash.slice(1) || "home"}>
        {hash === "#demo" ? (
          <Demo />
        ) : (
          <Cricket
            key={hash}
            history={hash === "#history"}
            view={hash.slice(1) || "home"}
          />
        )}
      </Frame>
    </Session.Provider>
  );
}
createRoot(document.getElementById("root")).render(
  <Recovery>
    <Router />
  </Recovery>,
);
if ("serviceWorker" in navigator && import.meta.env.PROD)
  navigator.serviceWorker.register("/sw.js");
