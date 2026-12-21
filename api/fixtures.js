const { load } = require("../src/main/resources/fixtures.cjs");
module.exports = async (req, res) => {
  const { view, date } = req.query;
  let key = "";
  if (view === "history") {
    const day =
      date ||
      new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" });
    if (typeof day !== "string" || !/^\d{4}-\d\d-\d\d$/.test(day))
      return res.status(400).end();
    key = day.split("-").reverse().join("-");
  } else if (
    typeof view === "string" &&
    /^card\/[a-z0-9-]{1,200}-\d{1,12}\/[a-z0-9-]{1,200}-\d{1,12}$/.test(view)
  ) {
    key = "/series/" + view.slice(5) + "/full-scorecard";
  } else if (view !== "live") return res.status(400).end();
  try {
    const data = await load(key);
    res.setHeader(
      "Cache-Control",
      "public, s-maxage=30, stale-while-revalidate=60",
    );
    return res.json(data);
  } catch {
    return res.status(503).json({ error: "Score feed unavailable" });
  }
};
