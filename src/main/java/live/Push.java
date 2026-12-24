package live;

import com.fasterxml.jackson.databind.*;
import java.io.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.config.annotation.*;

@RestController
class Push implements WebMvcConfigurer {

  final JdbcTemplate db;

  static volatile Map<String, String> identity = System.getenv();

  Push(JdbcTemplate db) throws Exception {
    this.db = db;
    if (
      !enabled() && "render".equals(System.getenv("SPRING_PROFILES_ACTIVE"))
    ) {
      var generator = new ProcessBuilder(
        "node",
        "-e",
        "console.log(JSON.stringify(require('web-push').generateVAPIDKeys()))"
      ).start();
      var keys = new ObjectMapper().readTree(generator.getInputStream());
      if (generator.waitFor() != 0) throw new IOException(
        "Web Push initialization failed"
      );
      db.update(
        "insert into push_identity values(1,?,?) on conflict(id) do nothing",
        keys.get("publicKey").asText(),
        keys.get("privateKey").asText()
      );
      identity = db.queryForObject(
        "select pub,secret from push_identity where id=1",
        (rs, i) ->
          Map.of(
            "VAPID_PUBLIC",
            rs.getString(1),
            "VAPID_PRIVATE",
            rs.getString(2),
            "VAPID_SUBJECT",
            frontendOrigin()
          )
      );
    }
  }

  static String frontendOrigin() {
    // Older Blueprint instances retain the manually entered value after sync.
    String origin = System.getenv("FRONTEND_ORIGIN");
    if (
      "render".equals(System.getenv("SPRING_PROFILES_ACTIVE")) &&
      "https://krikbuzz-live.vercel.app".equals(origin)
    ) return "https://krikbuzz-live-six.vercel.app";
    return origin;
  }

  public void addCorsMappings(CorsRegistry r) {
    String origin = frontendOrigin();
    if (origin != null && !origin.isBlank()) r.addMapping("/api/**")
      .allowedOrigins(origin)
      .allowedMethods("GET", "POST");
  }

  static boolean enabled() {
    return List.of("VAPID_PUBLIC", "VAPID_PRIVATE", "VAPID_SUBJECT")
      .stream()
      .allMatch(k -> !identity.getOrDefault(k, "").isBlank());
  }

  @GetMapping("/api/matches/demo/push")
  Object key() {
    return Map.of("publicKey", enabled() ? identity.get("VAPID_PUBLIC") : "");
  }

  static boolean allowedEndpoint(String url) {
    return url.matches(
      "https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|[a-z0-9-]+[.]notify[.]windows[.]com|web[.]push[.]apple[.]com)/[a-zA-Z0-9_:/=-]+"
    ) || url.matches(
      "https://[a-z0-9-]+[.]notify[.]windows[.]com/[a-zA-Z0-9_-]+/?[?]token=[a-zA-Z0-9_.~%+/=-]+"
    );
  }

  @PostMapping("/api/matches/demo/push")
  Object register(
    @RequestHeader("Authorization") String token,
    @RequestBody JsonNode data
  ) {
    var fan = Accounts.authenticate(db, token);
    String url = data.path("endpoint").asText();
    if (
      !enabled() ||
      data.toString().length() > 4096 ||
      !allowedEndpoint(url) ||
      !data.path("keys").path("auth").asText().matches("[a-zA-Z0-9_-]{22}") ||
      !data.path("keys").path("p256dh").asText().matches("[a-zA-Z0-9_-]{87}")
    ) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    db.update(
      "render".equals(System.getenv("SPRING_PROFILES_ACTIVE"))
        ? "insert into subscriptions values(?,?,?) on conflict(digest) do update set payload=excluded.payload"
        : "insert into subscriptions values(?,?,?) on duplicate key update payload=values(payload)",
      Accounts.digest(url),
      fan.email(),
      data.toString()
    );
    return Map.of("ok", true);
  }

  static void notifyFans(JdbcTemplate db, Match m, ObjectMapper json) {
    if (!enabled()) return;
    var rows = db.queryForList(
      "select payload from subscriptions",
      String.class
    );
    if (rows.isEmpty()) return;
    try {
      var worker = new ProcessBuilder("node", "notify.cjs").redirectError(
        ProcessBuilder.Redirect.INHERIT
      );
      for (String k : List.of("VAPID_PRIVATE", "VAPID_PUBLIC", "VAPID_SUBJECT"))
        worker.environment().put(k, identity.get(k));
      var proc = worker.start();
      try (var out = proc.getOutputStream()) {
        json.writeValue(
          out,
          Map.of(
            "rows",
            rows,
            "message",
            m.batter +
              " out · " +
              m.score +
              "/" +
              m.wickets +
              " (" +
              m.overs +
              ")"
          )
        );
      }
      try (var in = proc.inputReader()) {
        in.lines()
          .filter(s -> s.matches("[a-f0-9]{64}"))
          .forEach(id ->
            db.update("delete from subscriptions where digest=?", id)
          );
      }
      proc.waitFor();
    } catch (Exception e) {
      System.err.println("Wicket notification worker failed");
    }
  }
}
