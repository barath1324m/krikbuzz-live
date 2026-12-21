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

  @GetMapping("/api/scores")
  synchronized Object scores() {
    long now = System.currentTimeMillis();
    if (key != null && !key.isBlank() && now >= next) {
      next = now + 900000;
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
          for (var match : root.path("data"))
            if (
              match.path("teams").size() == 2 &&
              match.path("matchStarted").asBoolean()
            ) list.add(convert(match));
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
