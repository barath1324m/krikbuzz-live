package live;

import static org.springframework.http.HttpStatus.*;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/cricket/fans/{series}/{match}")
class Fans {

  final JdbcTemplate db;
  final Fixtures fixtures;

  @org.springframework.beans.factory.annotation.Autowired
  Scores scores;

  Fans(JdbcTemplate db, Fixtures fixtures) {
    this.db = db;
    this.fixtures = fixtures;
  }

  JsonNode card(String series, String match) {
    if (series.equals("cricketdata")) {
      UUID uuid;
      try {
        uuid = UUID.fromString(match);
      } catch (Exception ex) {
        throw new ResponseStatusException(NOT_FOUND);
      }
      JsonNode m = scores.find(match);
      if (m == null || m.path("finished").asBoolean()) {
        for (String folder : List.of("cards", "ipl")) {
          var file = new org.springframework.core.io.ClassPathResource(
            "static/" + folder + "/" + uuid + ".json"
          );
          if (file.exists()) try (var in = file.getInputStream()) {
            m = Ai.json.readTree(in);
            break;
          } catch (Exception ignored) {}
        }
      }
      if (m == null) throw new ResponseStatusException(NOT_FOUND);
      var c = Ai.json
        .createObjectNode()
        .put(
          "id",
          (uuid.getMostSignificantBits() ^ uuid.getLeastSignificantBits()) |
            Long.MIN_VALUE
        )
        .put("finished", m.path("finished").asBoolean());
      c.set("innings", m.path("innings"));
      return c;
    }
    var c = fixtures.card(series, match);
    if (
      !match.endsWith("-" + c.path("id").asLong())
    ) throw new ResponseStatusException(NOT_FOUND);
    return c;
  }

  final Map<String, Object> turns =
    new java.util.concurrent.ConcurrentHashMap<>();
  final java.util.concurrent.atomic.AtomicLong nextAi =
    new java.util.concurrent.atomic.AtomicLong();

  @GetMapping("/turn")
  Object turn(
    @PathVariable String series,
    @PathVariable String match,
    @RequestParam int innings
  ) {
    var game = card(series, match);
    if (
      !game.path("finished").asBoolean() ||
      innings < 1 ||
      innings > game.path("innings").size()
    ) return Map.of();
    String key = game.path("id").asText() + "/" + innings;
    if (turns.containsKey(key)) return turns.get(key);
    var overs = game
      .path("innings")
      .get(innings - 1)
      .path("oversLog");
    var list = new ArrayList<JsonNode>();
    overs.forEach(list::add);
    if (list.isEmpty()) return Map.of();
    var events = list
      .stream()
      .sorted(
        Comparator.comparingInt(
          (JsonNode o) -> o.get(1).asInt() + 9 * o.get(2).asInt()
        ).reversed()
      )
      .limit(8)
      .map(
        o ->
          "Over " +
          o.get(0).asInt() +
          " · " +
          o.get(1).asInt() +
          " runs, " +
          o.get(2).asInt() +
          " wickets · " +
          o.get(3).asInt() +
          "/" +
          o.get(4).asInt()
      )
      .toList();
    long now = System.currentTimeMillis(),
      due = nextAi.get();
    String result =
      now >= due && nextAi.compareAndSet(due, now + 60000)
        ? Ai.classify(
            "Pick the most decisive cricket over. Return one zero-based digit only.",
            events.toString()
          )
        : "";
    boolean ai =
      result.matches("[0-7]") && Integer.parseInt(result) < events.size();
    var response = Map.of(
      "text",
      events.get(ai ? Integer.parseInt(result) : 0),
      "ai",
      ai
    );
    if (turns.size() < 500) turns.put(key, response);
    return response;
  }

  @GetMapping("/chat")
  Object messages(@PathVariable String series, @PathVariable String match) {
    long id = card(series, match).path("id").asLong();
    var list = db.query(
      "select nickname,body,stamp from fixture_chat where fixture=? order by id desc limit 50",
      (r, n) ->
        new Accounts.Message(
          "chat",
          r.getString(1),
          r.getString(2),
          r.getLong(3)
        ),
      id
    );
    Collections.reverse(list);
    return list;
  }

  @PostMapping("/chat")
  Object chat(
    @PathVariable String series,
    @PathVariable String match,
    @RequestHeader(value = "Authorization", defaultValue = "") String token,
    @RequestBody Map<String, String> body
  ) {
    var user = Accounts.authenticate(db, token);
    String text = Accounts.field(body, "text", 300);
    long id = card(series, match).path("id").asLong();
    if (Ai.abusive(text)) throw new ResponseStatusException(
      UNPROCESSABLE_ENTITY
    );
    synchronized (this) {
      long now = System.currentTimeMillis();
      if (
        db.queryForObject(
          "select count(*) from fixture_chat where email=? and stamp>?",
          Integer.class,
          user.email(),
          now - 10000
        ) >= 5
      ) throw new ResponseStatusException(TOO_MANY_REQUESTS);
      db.update(
        "insert into fixture_chat(fixture,email,nickname,body,stamp) values(?,?,?,?,?)",
        id,
        user.email(),
        user.name(),
        text,
        now
      );
      return new Accounts.Message("chat", user.name(), text, now);
    }
  }

  static int next(JsonNode c) {
    var list = c.path("innings");
    if (
      c.path("finished").asBoolean() ||
      list.isEmpty() ||
      !"live".equals(c.path("coverage").asText())
    ) return 0;
    var i = list.get(list.size() - 1);
    var log = i.path("oversLog");
    if (
      log.isEmpty() ||
      !i.path("current").asBoolean() ||
      i.path("wickets").asInt() >= 10
    ) return 0;
    int over =
      log
        .get(log.size() - 1)
        .get(0)
        .asInt() + 1;
    int limit = i.path("limit").asInt();
    if (limit > 0 && (over - 1) * i.path("perOver").asInt(6) >= limit) return 0;
    return over;
  }

  @PostMapping("/predictions")
  Object predict(
    @PathVariable String series,
    @PathVariable String match,
    @RequestHeader(value = "Authorization", defaultValue = "") String token,
    @RequestBody App.Pick pick
  ) {
    var user = Accounts.authenticate(db, token);
    var c = card(series, match);
    if (
      pick.bucket() == null || !Match.buckets.contains(pick.bucket())
    ) throw new ResponseStatusException(BAD_REQUEST);
    if (
      pick.over() < 1 ||
      pick.over() != next(c) ||
      pick.innings() != c.path("innings").size()
    ) throw new ResponseStatusException(CONFLICT);
    db.update(
      "insert into fixture_picks(fixture,innings,ov,email,bucket) values(?,?,?,?,?)",
      c.path("id").asLong(),
      pick.innings(),
      pick.over(),
      user.email(),
      pick.bucket()
    );
    return pick;
  }

  @GetMapping("/board")
  Object board(
    @PathVariable String series,
    @PathVariable String match,
    @RequestHeader(value = "Authorization", defaultValue = "") String token
  ) {
    var c = card(series, match);
    long id = c.path("id").asLong();
    int next = next(c),
      innings = c.path("innings").size();
    Map<String, Integer> totals = new LinkedHashMap<>();
    Map<String, String> names = new HashMap<>();
    String email = token.isBlank()
      ? ""
      : Accounts.authenticate(db, token).email();
    String[] choice = { "" };
    var mine = new TreeMap<Integer, Integer>();
    db.query(
      "select fans.email,nickname,innings,ov,bucket from fixture_picks join fans using(email) where fixture=?",
      rs -> {
        int n = rs.getInt(3),
          over = rs.getInt(4);
        String key = rs.getString(1),
          bucket = rs.getString(5);
        if (n == innings && over == next && email.equals(key)) choice[0] =
          bucket;
        for (var o : c
          .path("innings")
          .path(n - 1)
          .path("oversLog")) {
          if (
            o.get(0).asInt() == over &&
            (o.get(5).asBoolean() ||
              n < innings ||
              c.path("finished").asBoolean())
          ) {
            totals.merge(
              key,
              Match.points(bucket, o.get(1).asInt()),
              Integer::sum
            );
            names.put(key, rs.getString(2));
            if (email.equals(key)) mine.put(
              n * 10000 + over,
              Match.points(bucket, o.get(1).asInt())
            );
            break;
          }
        }
      },
      id
    );
    var board = totals
      .entrySet()
      .stream()
      .sorted(Map.Entry.<String, Integer>comparingByValue().reversed())
      .limit(50)
      .map(e -> Map.of("name", names.get(e.getKey()), "points", e.getValue()))
      .toList();
    int best = 0,
      count = 0,
      last = 0;
    for (var p : mine.entrySet()) {
      count = p.getValue() == 10 ? (last + 1 == p.getKey() ? count + 1 : 1) : 0;
      last = p.getKey();
      best = Math.max(best, count);
    }
    return Map.of(
      "best",
      best,
      "leader",
      totals.getOrDefault(email, 0) > 0 &&
        totals.get(email).equals(Collections.max(totals.values())),
      "next",
      next,
      "innings",
      innings,
      "choice",
      choice[0],
      "leaders",
      board
    );
  }
}
