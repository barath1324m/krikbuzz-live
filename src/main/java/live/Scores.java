package live;

import com.fasterxml.jackson.databind.*;
import java.net.*;
import java.net.http.*;
import java.time.Duration;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
class Scores {

  static final String key = System.getenv("CRICKET_API_KEY");
  final org.springframework.jdbc.core.JdbcTemplate db;
  final ScoreStream stream;
  final java.util.concurrent.locks.ReentrantLock lock =
    new java.util.concurrent.locks.ReentrantLock();
  volatile long next;
  volatile JsonNode saved;
  long secondary;
  final Map<String, JsonNode> fixtures =
    new java.util.concurrent.ConcurrentHashMap<>();
  final Map<String, JsonNode> details =
    new java.util.concurrent.ConcurrentHashMap<>();
  final Map<String, Long> attempted = new HashMap<>();
  final java.util.concurrent.atomic.AtomicBoolean pending =
    new java.util.concurrent.atomic.AtomicBoolean();

  Scores(org.springframework.jdbc.core.JdbcTemplate db, ScoreStream stream) {
    this.db = db;
    this.stream = stream;
  }

  @jakarta.annotation.PostConstruct
  void init() {
    db.execute(
      "create table if not exists score_budget(stamp bigint primary key,kind varchar(12))"
    );
    db.execute(
      "create table if not exists score_cache(slot varchar(24) primary key,payload text)"
    );
    for (var s : db.queryForList(
      "select payload from score_cache where slot='latest'",
      String.class
    )) {
      try {
        saved = Ai.json.readTree(s);
        next = saved.path("next").asLong();
      } catch (Exception ignored) {}
    }
  }

  // Preserve observations across refreshes without manufacturing missing balls.
  static void observations(JsonNode previous, JsonNode current) {
    if (current.path("scheduled").asBoolean()) return;
    for (var line : current.path("innings")) {
      var i = (com.fasterxml.jackson.databind.node.ObjectNode) line;
      var samples = i.putArray("samples");
      if (previous != null) for (var old : previous.path("innings")) {
        if (
          !old.path("team").equals(i.path("team")) ||
          !old.path("number").equals(i.path("number"))
        ) continue;
        for (var sample : old.path("samples"))
          if (
            sample.path("legal").asInt() <= i.path("balls").asInt() &&
            sample.path("score").asInt() <= i.path("runs").asInt()
          ) samples.add(sample);
      }
      var last = samples.path(samples.size() - 1);
      if (
        !last.path("score").equals(i.path("runs")) ||
        !last.path("wickets").equals(i.path("wickets")) ||
        !last.path("legal").equals(i.path("balls"))
      ) {
        samples
          .addObject()
          .put("score", i.path("runs").asInt())
          .put("wickets", i.path("wickets").asInt())
          .put("over", i.path("overs").asText())
          .put("legal", i.path("balls").asInt())
          .put(
            "runs",
            last.isMissingNode()
              ? 0
              : i.path("runs").asInt() - last.path("score").asInt()
          )
          .put(
            "wicket",
            !last.isMissingNode() &&
              i.path("wickets").asInt() > last.path("wickets").asInt()
          );
      }
      while (samples.size() > 120) samples.remove(0);
    }
  }

  boolean reserve(String kind, long now, int cap) {
    db.update("delete from score_budget where stamp<?", now - 86400000);
    if (
      db.queryForObject(
        "select count(*) from score_budget where kind=?",
        Integer.class,
        kind
      ) >= cap
    ) return false;
    try {
      db.update("insert into score_budget values(?,?)", now, kind);
      return true;
    } catch (org.springframework.dao.DuplicateKeyException e) {
      return false;
    }
  }

  static long interval(boolean live, boolean soon, boolean featured, int used) {
    if (used >= 82) return 3600000;
    if (live) return used < 54
      ? featured
        ? 180000
        : 300000
      : used < 72
        ? 600000
        : 1200000;
    return soon ? 900000 : 3600000;
  }

  JsonNode fetch(String query) throws Exception {
    var req = HttpRequest.newBuilder(
      URI.create(
        "https://api.cricapi.com/v1/" +
          query +
          "apikey=" +
          URLEncoder.encode(key, java.nio.charset.StandardCharsets.UTF_8)
      )
    )
      .timeout(Duration.ofSeconds(9))
      .build();
    var response = Ai.http.send(req, HttpResponse.BodyHandlers.ofString());
    if (response.statusCode() != 200) throw new IllegalStateException();
    return Ai.json.readTree(response.body()).path("data");
  }

  static String utc(String s) {
    if (s.isBlank()) return "";
    try {
      return java.time.Instant.parse(s.endsWith("Z") ? s : s + "Z").toString();
    } catch (Exception e) {
      return "";
    }
  }

  static JsonNode compact(JsonNode game) {
    var m = Ai.json.createObjectNode();
    String state = game.path("ms").asText().toLowerCase(Locale.ROOT);
    String start = utc(game.path("dateTimeGMT").asText());
    String series = game.path("series").asText();
    if (
      start.isEmpty() || !Set.of("fixture", "live", "result").contains(state)
    ) return null;
    m.put("start", start)
      .put("date", start.substring(0, 10))
      .put("id", game.path("id").asText())
      .put(
        "series",
        series.isBlank()
          ? game.path("t1").asText() + " vs " + game.path("t2").asText()
          : series
      )
      .put("title", game.path("matchType").asText().toUpperCase(Locale.ROOT))
      .put("format", m.path("title").asText())
      .put("source", "CricketData")
      .put("status", game.path("status").asText())
      .put("scheduled", state.equals("fixture"))
      .put("finished", state.equals("result"))
      .put("venue", game.path("venue").asText());
    var teams = m.putArray("teams");
    var innings = m.putArray("innings");
    for (String t : List.of("t1", "t2")) {
      String label = game.path(t).asText(),
        name = label.replaceFirst("\\s*\\[[^]]+\\]$", "").trim();
      if (name.isBlank()) return null;
      String score = game.path(t + "s").asText();
      teams
        .addObject()
        .put("name", name)
        .put("logo", game.path(t + "img").asText())
        .put(
          "short",
          label.equals(name)
            ? name
            : label.substring(label.lastIndexOf('[') + 1, label.length() - 1)
        )
        .put("score", score);
      var match = java.util.regex.Pattern.compile(
        "(\\d+)\\s*/\\s*(\\d+)\\s*\\((\\d+(?:\\.\\d+)?)"
      ).matcher(score);
      while (match.find()) {
        String over = match.group(3);
        int balls =
          (int) Double.parseDouble(over) * 6 +
          (over.contains(".") ? Integer.parseInt(over.split("\\.")[1]) : 0);
        var i = innings
          .addObject()
          .put("team", name)
          .put("runs", Integer.parseInt(match.group(1)))
          .put("wickets", Integer.parseInt(match.group(2)))
          .put("overs", over)
          .put("balls", balls)
          .put("perOver", 6)
          .put("number", innings.size());
        for (String field : List.of(
          "bat",
          "bowl",
          "falls",
          "oversLog",
          "partnerships"
        ))
          i.putArray(field);
      }
    }
    return m;
  }

  @org.springframework.scheduling.annotation.Scheduled(fixedDelay = 1000)
  void tick() {
    if (
      !stream.fans.isEmpty() &&
      System.currentTimeMillis() >= next &&
      key != null &&
      pending.compareAndSet(false, true)
    ) Thread.startVirtualThread(() -> {
      try {
        refresh();
      } finally {
        pending.set(false);
      }
    });
  }

  @GetMapping("/api/scores")
  JsonNode scores() {
    if (
      key != null && !key.isBlank() && System.currentTimeMillis() >= next
    ) refresh();
    if (saved == null) throw new ResponseStatusException(
      HttpStatus.SERVICE_UNAVAILABLE
    );
    return saved;
  }

  void refresh() {
    lock.lock();
    try {
      long now = System.currentTimeMillis();
      if (now < next) return;
      next = now + 600000;
      if (!reserve("list", now, 86)) {
        next = now + 1800000;
        return;
      }
      var map = new LinkedHashMap<String, JsonNode>();
      boolean live = false,
        soon = false,
        featured = false;
      try {
        for (var g : fetch("cricScore?")) {
          JsonNode m = compact(g);
          if (m == null) continue;
          map.put(m.path("id").asText(), m);
          if (m.path("scheduled").asBoolean()) {
            long diff =
              java.time.Instant.parse(m.path("start").asText()).toEpochMilli() -
              now;
            if (diff < 3600000 && diff > -3600000) soon = true;
          } else if (!m.path("finished").asBoolean()) {
            live = true;
            if (
              m
                .toString()
                .matches("(?is).*\\b(ipl|indian premier league|india)\\b.*")
            ) featured = true;
          }
        }
      } catch (Exception ignored) {}
      if (
        map.isEmpty() &&
        saved != null &&
        now < secondary &&
        reserve("list", System.currentTimeMillis() + 2, 86)
      ) {
        try {
          for (var g : fetch("currentMatches?offset=0&")) {
            if (g.path("teams").size() != 2) continue;
            map.put(g.path("id").asText(), Ai.json.valueToTree(convert(g)));
            if (
              g.path("matchStarted").asBoolean() &&
              !g.path("matchEnded").asBoolean()
            ) live = true;
          }
        } catch (Exception ignored) {}
      }
      if (map.isEmpty() || now >= secondary) {
        secondary = now + 21600000;
        try {
          if (reserve("extra", System.currentTimeMillis() + 1, 5)) {
            for (var g : fetch("currentMatches?offset=0&")) {
              if (g.path("teams").size() != 2) continue;
              String id = g.path("id").asText();
              fixtures.put(id, g);
              if (!map.containsKey(id)) {
                var m = Ai.json.valueToTree(convert(g));
                map.put(id, m);
                if (
                  g.path("matchStarted").asBoolean() &&
                  !g.path("matchEnded").asBoolean()
                ) live = true;
              }
            }
          }
        } catch (Exception ignored) {}
      }
      if (map.isEmpty()) return;
      int used = db.queryForObject(
        "select count(*) from score_budget where kind='list'",
        Integer.class
      );
      next = now + interval(live, soon, featured, used);
      // A short, shared burst while fans are watching. Keep the rolling quota intact.
      if (live && !stream.fans.isEmpty() && used < 54)
        next = now + (used < 12 ? 30000 : 120000);
      if (!live) for (var m : map.values())
        if (m.path("scheduled").asBoolean()) {
          try {
            long due =
              java.time.Instant.parse(m.path("start").asText()).toEpochMilli() +
              60000;
            if (due > now) next = Math.min(next, due);
          } catch (Exception ignored) {}
        }
      if (used > 55) {
        Long oldest = db.queryForObject(
          "select min(stamp) from score_budget where kind='list'",
          Long.class
        );
        if (oldest != null) next = Math.max(
          next,
          now + (oldest + 86400000 - now) / (87 - used)
        );
      }
      var prior = new HashMap<String, JsonNode>();
      if (saved != null) for (var m : saved.path("matches"))
        prior.put(m.path("id").asText(), m);
      for (var entry : map.entrySet()) {
        var old = prior.get(entry.getKey());
        if (
          !entry.getValue().path("finished").asBoolean() ||
          (old != null &&
            (!old.path("finished").asBoolean() ||
              old.at("/innings/0/samples").isArray()))
        ) observations(old, entry.getValue());
      }
      for (var m : map.values())
        ((com.fasterxml.jackson.databind.node.ObjectNode) m).put(
          "checked",
          now
        );
      var out = Ai.json
        .createObjectNode()
        .put("source", "CricketData")
        .put("checked", now)
        .put("next", next);
      out.putArray("matches").addAll(map.values());
      String json = out.toString();
      if (
        db.update(
          "update score_cache set payload=? where slot='latest'",
          json
        ) == 0
      ) db.update("insert into score_cache values('latest',?)", json);
      saved = out;
      stream.send(json);
    } finally {
      lock.unlock();
    }
  }

  JsonNode find(String id) {
    if (saved != null) for (var m : saved.path("matches"))
      if (m.path("id").asText().equals(id)) return m;
    return null;
  }

  @GetMapping("/api/scores/{id}")
  JsonNode detail(@PathVariable UUID id) {
    String fixture = id.toString();
    lock.lock();
    try {
      long now = System.currentTimeMillis();
      JsonNode game = find(fixture),
        old = details.get(fixture);
      if (
        old != null &&
        (old.path("finished").asBoolean() ||
          now - old.path("checked").asLong() < 600000)
      ) return old;
      if (
        game == null || game.path("scheduled").asBoolean()
      ) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
      attempted.values().removeIf(expiry -> expiry <= now);
      if (!attempted.containsKey(fixture) && reserve("card", now, 9)) {
        attempted.put(fixture, now + 1800000);
        try {
          var data = fetch("match_scorecard?id=" + fixture + "&");
          var raw = data.path("score").isArray() ? data : fixtures.get(fixture);
          if (raw != null) {
            var card =
              (com.fasterxml.jackson.databind.node.ObjectNode) playerCard(
                raw,
                data
              );
            card
              .put("finished", game.path("finished").asBoolean())
              .put("status", game.path("status").asText());
            if (details.size() >= 100) details.remove(
              details.keySet().iterator().next()
            );
            details.put(fixture, card);
            return card;
          }
        } catch (Exception ignored) {}
      }
      if (old != null) return old;
      throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
    } finally {
      lock.unlock();
    }
  }

  static JsonNode playerCard(JsonNode game, JsonNode data) {
    String id = game.path("id").asText();
    if (
      id.isBlank() ||
      !id.equals(data.path("id").asText()) ||
      data.path("scorecard").isEmpty()
    ) throw new IllegalArgumentException();
    var card = Ai.json.createObjectNode();
    card
      .put("fixture", id)
      .put("source", "CricketData")
      .put("finished", true)
      .put("checked", System.currentTimeMillis())
      .put("status", game.path("status").asText())
      .put("toss", data.path("tossWinner").asText());
    card.putArray("squads");
    card.putArray("recent");
    var innings = card.putArray("innings");
    for (var line : data.path("scorecard")) {
      String label = line.path("inning").asText();
      JsonNode score = null;
      for (var s : game.path("score"))
        if (!label.isBlank() && label.equals(s.path("inning").asText())) score =
          s;
      if (
        score == null || line.path("batting").isEmpty()
      ) throw new IllegalArgumentException();
      var i = innings.addObject();
      i.put("team", label.replaceFirst("(?i)\\s+inning.*$", ""))
        .put("number", innings.size())
        .put("runs", score.path("r").asInt())
        .put("wickets", score.path("w").asInt())
        .put("overs", score.path("o").asDouble())
        .put("perOver", 6);
      double overs = score.path("o").asDouble();
      i.put("balls", (int) overs * 6 + Math.round((overs - (int) overs) * 10));
      var bat = i.putArray("bat");
      int runs = 0;
      for (var b : line.path("batting")) {
        runs += b.path("r").asInt();
        bat
          .addArray()
          .add(b.path("batsman").path("name").asText())
          .add(b.get("r"))
          .add(b.get("b"))
          .add(b.get("4s"))
          .add(b.get("6s"))
          .add(b.get("sr"))
          .add(
            b.path("dismissal-text").asText(b.path("dismissal").asText("–"))
          );
      }
      if (runs > score.path("r").asInt()) throw new IllegalArgumentException();
      i.put("extras", score.path("r").asInt() - runs);
      var bowl = i.putArray("bowl");
      for (var b : line.path("bowling"))
        bowl
          .addArray()
          .add(b.path("bowler").path("name").asText())
          .add(b.get("o"))
          .add(b.get("m"))
          .add(b.get("r"))
          .add(b.get("w"))
          .add(b.get("eco"));
      for (String k : List.of("falls", "oversLog", "partnerships"))
        i.putArray(k);
    }
    return card;
  }

  static Map<String, Object> convert(JsonNode game) {
    var result = new HashMap<String, Object>();
    var teams = new ArrayList<Object>();
    for (var team : game.path("teams")) {
      String name = team.asText(),
        shortName = name;
      for (var t : game.path("teamInfo"))
        if (t.path("name").asText().equalsIgnoreCase(name)) shortName = t
          .path("shortname")
          .asText(name);
      var scores = new ArrayList<String>();
      for (var score : game.path("score")) {
        String side = score
          .path("inning")
          .asText()
          .replaceFirst("(?i)\\s+inning.*$", "")
          .trim();
        if (
          side.equalsIgnoreCase(name) || side.equalsIgnoreCase(shortName)
        ) scores.add(
          score.path("r").asText() +
            "/" +
            score.path("w").asText() +
            " (" +
            score.path("o").asText() +
            " ov)"
        );
      }
      teams.add(
        Map.of(
          "name",
          name,
          "short",
          shortName,
          "score",
          String.join(" & ", scores)
        )
      );
    }
    String title = game.path("name").asText();
    var lines = Ai.json.createArrayNode();
    for (var score : game.path("score")) {
      double overs = score.path("o").asDouble();
      var i = lines
        .addObject()
        .put(
          "team",
          score.path("inning").asText().replaceFirst("(?i)\\s+inning.*$", "")
        )
        .put("runs", score.path("r").asInt())
        .put("wickets", score.path("w").asInt())
        .put("overs", score.path("o").asText())
        .put("balls", (int) overs * 6 + Math.round((overs - (int) overs) * 10))
        .put("perOver", 6)
        .put("number", lines.size());
      for (String field : List.of(
        "bat",
        "bowl",
        "falls",
        "oversLog",
        "partnerships"
      ))
        i.putArray(field);
    }
    result.put("innings", lines);
    result.put("series", title);
    result.put(
      "scheduled",
      !game.path("matchStarted").asBoolean() &&
        !game.path("matchEnded").asBoolean()
    );
    result.put("start", utc(game.path("dateTimeGMT").asText()));
    result.put("title", game.path("date").asText());
    result.put(
      "format",
      game.path("matchType").asText().toUpperCase(Locale.ROOT)
    );
    result.put("teams", teams);
    result.put("finished", game.path("matchEnded").asBoolean());
    result.put("source", "CricketData");
    for (String field : List.of("date", "status", "venue", "id"))
      result.put(field, game.path(field).asText());
    return result;
  }
}
