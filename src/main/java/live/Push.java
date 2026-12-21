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

  Push(JdbcTemplate db) {
    this.db = db;
  }

  public void addCorsMappings(CorsRegistry r) {
    String origin = System.getenv("FRONTEND_ORIGIN");
    if (origin != null && !origin.isBlank()) r.addMapping("/api/**")
      .allowedOrigins(origin)
      .allowedMethods("GET", "POST");
  }

  static boolean enabled() {
    return List.of("VAPID_PUBLIC", "VAPID_PRIVATE", "VAPID_SUBJECT")
      .stream()
      .allMatch(k -> !System.getenv().getOrDefault(k, "").isBlank());
  }

  @GetMapping("/api/matches/demo/push")
  Object key() {
    return Map.of("publicKey", enabled() ? System.getenv("VAPID_PUBLIC") : "");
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
      !url.matches(
        "https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|[a-z0-9-]+[.]notify[.]windows[.]com|web[.]push[.]apple[.]com)/[a-zA-Z0-9_:/=-]+"
      ) ||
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
      var proc = new ProcessBuilder("node", "notify.cjs")
        .redirectError(ProcessBuilder.Redirect.INHERIT)
        .start();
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
