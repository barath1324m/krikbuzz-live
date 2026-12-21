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
  long next;
  Map<String, Object> saved;
  final Map<String, JsonNode> fixtures = new HashMap<>();
  final Map<String, JsonNode> details = new LinkedHashMap<>();
  final Map<String, Long> attempted = new HashMap<>();
  final Deque<Long> requests = new ArrayDeque<>();

  @GetMapping("/api/scores")
  synchronized Object scores() {
    long now = System.currentTimeMillis();
    if (key != null && !key.isBlank() && now >= next) {
      next = now + 1800000;
      try {
        var req = HttpRequest.newBuilder(
          URI.create(
            "https://api.cricapi.com/v1/currentMatches?offset=0&apikey=" +
              URLEncoder.encode(key, java.nio.charset.StandardCharsets.UTF_8)
          )
        )
          .timeout(Duration.ofSeconds(10))
          .build();
        var response = Ai.http.send(req, HttpResponse.BodyHandlers.ofString());
        var root = Ai.json.readTree(response.body());
        if (response.statusCode() == 200 && root.path("data").isArray()) {
          var list = new ArrayList<Map<String, Object>>();
          fixtures.clear();
          for (var match : root.path("data"))
            if (
              match.path("teams").size() == 2 &&
              match.path("matchStarted").asBoolean()
            ) {
              fixtures.put(match.path("id").asText(), match);
              list.add(convert(match));
            }
          saved = Map.of(
            "matches",
            list,
            "checked",
            now,
            "source",
            "CricketData"
          );
        }
      } catch (Exception ignored) {}
    }
    if (
      saved == null || now - (long) saved.get("checked") > 3600000
    ) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
    return saved;
  }

  @GetMapping("/api/scores/{id}")
  synchronized JsonNode detail(@PathVariable UUID id) {
    String fixture = id.toString();
    if (details.containsKey(fixture)) return details.get(fixture);
    scores();
    JsonNode game = fixtures.get(fixture);
    if (
      game == null || !game.path("matchEnded").asBoolean()
    ) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    long now = System.currentTimeMillis();
    while (!requests.isEmpty() && requests.peek() < now - 86400000)
      requests.remove();
    attempted.values().removeIf(expiry -> expiry <= now);
    if (
      requests.size() >= 48 || attempted.containsKey(fixture)
    ) throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS);
    requests.add(now);
    attempted.put(fixture, now + 1800000);
    try {
      var req = HttpRequest.newBuilder(
        URI.create(
          "https://api.cricapi.com/v1/match_scorecard?id=" +
            fixture +
            "&apikey=" +
            URLEncoder.encode(key, java.nio.charset.StandardCharsets.UTF_8)
        )
      )
        .timeout(Duration.ofSeconds(10))
        .build();
      var response = Ai.http.send(req, HttpResponse.BodyHandlers.ofString());
      var data = Ai.json.readTree(response.body()).path("data");
      var card = playerCard(game, data);
      if (details.size() >= 100) details.remove(
        details.keySet().iterator().next()
      );
      details.put(fixture, card);
      return card;
    } catch (Exception ignored) {
      throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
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
    result.put("series", title);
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
