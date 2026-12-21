import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";
import Cricket from "./Cricket.jsx";
import { Session } from "./MatchRoom.jsx";

function Router() {
  const [hash, route] = useState(location.hash);
  const [user, login] = useState(() =>
    JSON.parse(localStorage.getItem("login") || "null"),
  );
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
    localStorage.setItem("login", JSON.stringify(value));
  }
  return (
    <Session.Provider value={{ user, save }}>
      <Cricket key={hash} history={hash === "#history"} />
    </Session.Provider>
  );
}
createRoot(document.getElementById("root")).render(<Router />);
if ("serviceWorker" in navigator && import.meta.env.PROD)
  navigator.serviceWorker.register("/sw.js");
