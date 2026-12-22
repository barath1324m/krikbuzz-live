import { load } from "./src/main/resources/fixtures.cjs";
import fs from "node:fs/promises";
const base = process.env.BASE || "https://krikbuzz-live-api-keby.onrender.com";
const { matches } = await (await fetch(base + "/api/scores")).json();
const { matches: history } = await load(
  matches
    .filter((m) => m.finished)
    .map((m) => m.date)
    .sort()
    .at(-1)
    .split("-")
    .reverse()
    .join("-"),
);
const name = (s) =>
  s
    .toLowerCase()
    .replace(" (india)", "")
    .replace("&", "and")
    .replace(/^keralam$/, "kerala")
    .trim();
await fs.mkdir("public/cards", { recursive: true });
const indexFile = "public/cards/index.json";
const index = JSON.parse(
  await fs.readFile(indexFile, "utf8").catch(() => "{}"),
);
for (const m of matches) {
  if (!m.finished || !/^[-a-f0-9]{36}$/i.test(m.id)) continue;
  const candidates = history.filter(
    (v) =>
      v.finished &&
      v.date === m.date &&
      m.teams.every((t) =>
        v.teams.some(
          (w) =>
            name(w.name) === name(t.name) &&
            (!t.score ||
              t.score.split(" ")[0].replace(/\/10$/, "") ===
                w.score?.replace(/\/10$/, "")),
        ),
      ),
  );
  if (candidates.length !== 1) {
    console.log("No unique match", m.id);
    continue;
  }
  const file = "public/cards/" + m.id + ".json";
  if (await fs.stat(file).catch(() => null)) {
    index[m.id] ??= {
      ...m,
      venue: m.venue || candidates[0].venue,
      title: candidates[0].title,
      series: m.series || candidates[0].series,
    };
    continue;
  }
  try {
    const card = await load(
      "/series/" + candidates[0].card + "/full-scorecard",
    );
    if (
      !card.finished ||
      card.id !== candidates[0].id ||
      !card.innings.some((i) => i.bat.length)
    )
      throw Error("Incomplete card");
    await fs.writeFile(
      file,
      JSON.stringify({ ...card, source: "ESPNcricinfo", fixture: m.id }),
    );
    index[m.id] ??= {
      ...m,
      venue: m.venue || candidates[0].venue,
      title: candidates[0].title,
      series: m.series || candidates[0].series,
    };
    console.log(
      m.teams[0].short,
      card.innings.map((i) => i.bat.length + "/" + i.bowl.length).join(" "),
    );
  } catch (e) {
    console.log(m.id, e.message);
  }
}
await fs.writeFile(indexFile, JSON.stringify(index));
