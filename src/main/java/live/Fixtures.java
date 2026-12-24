package live;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.springframework.http.HttpStatus.*;

import com.fasterxml.jackson.databind.*;
import java.io.*;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.concurrent.TimeUnit;
import org.springframework.core.io.ClassPathResource;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
class Fixtures {

  private final ObjectMapper mapper;
  private final String adapter;
  private final Map<String, JsonNode> cache = new LinkedHashMap<>();
  private final Map<String, Long> retryAfter = new HashMap<>();
  private final Object liveLock = new Object(),
    historyLock = new Object();
  private static final ZoneId IST = ZoneId.of("Asia/Kolkata");
  private final Object[] cardLocks = {
    new Object(),
    new Object(),
    new Object(),
    new Object(),
  };

  @GetMapping("/api/cricket/card/{series}/{match}")
  JsonNode card(@PathVariable String series, @PathVariable String match) {
    for (String part : List.of(series, match)) {
      if (
        !part.matches("[a-z0-9-]{1,200}-[0-9]{1,12}")
      ) throw new ResponseStatusException(BAD_REQUEST);
    }
    String key = "/series/" + series + "/" + match + "/full-scorecard";
    String number = match.substring(match.lastIndexOf('-') + 1);
    var file = new ClassPathResource("static/cards/" + number + ".json");
    if (file.exists()) {
      try (var input = file.getInputStream()) {
        var saved = mapper.readTree(input);
        if (saved.path("id").asText().equals(number) &&
            saved.path("archivePath").asText().equals(series + "/" + match)) return saved;
      } catch (IOException ignored) {
        // The upstream scorecard is still available as a fallback.
      }
    }
    return fetch(
      key,
      cardLocks[Math.floorMod(key.hashCode(), cardLocks.length)],
      30000
    );
  }

  Fixtures(ObjectMapper mapper) throws IOException {
    this.mapper = mapper;
    adapter = new ClassPathResource("fixtures.cjs").getContentAsString(UTF_8);
  }

  @GetMapping("/api/cricket/{view:live|history}")
  JsonNode fixtures(
    @PathVariable String view,
    @RequestParam(required = false) LocalDate date
  ) {
    LocalDate today = LocalDate.now(IST);
    boolean history = view.equals("history");
    if (date == null) date = today;
    if (
      date.isAfter(today) || date.getYear() < 1877
    ) throw new ResponseStatusException(BAD_REQUEST);
    String key = history
      ? date.format(DateTimeFormatter.ofPattern("dd-MM-yyyy"))
      : "";
    return fetch(
      key,
      history ? historyLock : liveLock,
      !history ? 30000 : date.equals(today) ? 180000 : 86400000
    );
  }

  private JsonNode fetch(String key, Object lock, long ttl) {
    synchronized (lock) {
      long now = System.currentTimeMillis();
      JsonNode saved;
      synchronized (cache) {
        saved = cache.get(key);
        if (saved != null && saved.path("finished").asBoolean()) ttl = 86400000;
        if (
          saved != null && now - saved.path("checked").asLong() < ttl
        ) return saved;
        retryAfter.values().removeIf(t -> t <= now);
        if (retryAfter.containsKey(key)) throw new ResponseStatusException(
          SERVICE_UNAVAILABLE
        );
        retryAfter.put(key, now + 30000);
      }
      try {
        Process process = new ProcessBuilder("node", "-", key)
          .redirectError(ProcessBuilder.Redirect.INHERIT)
          .start();
        try {
          try (OutputStream input = process.getOutputStream()) {
            input.write(adapter.getBytes(UTF_8));
          }
          JsonNode result = mapper.readTree(process.getInputStream());
          if (
            !process.waitFor(2, TimeUnit.SECONDS) ||
            process.exitValue() != 0 ||
            result == null ||
            !result.path(key.startsWith("/") ? "innings" : "matches").isArray()
          ) throw new IOException();
          synchronized (cache) {
            if (cache.size() >= 32) cache.remove(
              cache.keySet().iterator().next()
            );
            cache.put(key, result);
          }
          return result;
        } finally {
          if (process.isAlive()) process.destroyForcibly();
        }
      } catch (Exception ex) {
        throw new ResponseStatusException(
          SERVICE_UNAVAILABLE,
          "Scores unavailable"
        );
      }
    }
  }
}
