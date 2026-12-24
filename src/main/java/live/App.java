package live;

import static org.springframework.http.HttpStatus.*;

import com.fasterxml.jackson.databind.*;
import jakarta.annotation.PostConstruct;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.zip.*;
import org.springframework.boot.*;
import org.springframework.boot.autoconfigure.*;
import org.springframework.jdbc.core.*;
import org.springframework.scheduling.annotation.*;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody;
import org.springframework.web.socket.*;
import org.springframework.web.socket.config.annotation.*;
import org.springframework.web.socket.handler.TextWebSocketHandler;
import org.springframework.web.util.UriComponentsBuilder;

@SpringBootApplication
@EnableScheduling
@EnableWebSocket
@RestController
public class App extends TextWebSocketHandler implements WebSocketConfigurer {

  public static void main(String[] args) {
    SpringApplication.run(App.class, args);
  }

  final JdbcTemplate db;
  final ObjectMapper json;
  final TransactionTemplate tx;
  final Set<Peer> peers = ConcurrentHashMap.newKeySet();
  Match state;
  boolean archive = Boolean.parseBoolean(System.getenv("ARCHIVE_BALLS"));

  App(JdbcTemplate db, ObjectMapper json, TransactionTemplate tx) {
    this.db = db;
    this.json = json;
    this.tx = tx;
  }

  String encode(Object o) {
    try {
      return json.writeValueAsString(o);
    } catch (Exception e) {
      throw new IllegalStateException(e);
    }
  }

  Match decode(String s) {
    try {
      return json.readValue(s, Match.class);
    } catch (Exception e) {
      throw new IllegalStateException(e);
    }
  }

  @PostConstruct
  void start() {
    if ("render".equals(System.getenv("SPRING_PROFILES_ACTIVE"))) archive =
      true;
    state = db
      .query("select payload from balls order by seq desc limit 1", (rs, i) ->
        decode(rs.getString(1))
      )
      .stream()
      .findFirst()
      .orElseGet(Match::new);
    if (state.seq == 0) deliver();
  }

  @GetMapping("/api/health")
  Object health() {
    return Map.of("status", "ok");
  }

  @GetMapping("/api/ready")
  Object ready() {
    var latest = historyLatest();
    if (
      System.currentTimeMillis() - latest.stamp > 10000
    ) throw new ResponseStatusException(SERVICE_UNAVAILABLE);
    return Map.of("status", "ok", "seq", latest.seq, "serverTime", System.currentTimeMillis());
  }

  @GetMapping("/api/matches")
  synchronized Object matches() {
    return Map.of(
      "matches",
      List.of(
        Map.of(
          "id",
          "demo",
          "teams",
          List.of("India", "Australia"),
          "status",
          "live",
          "score",
          state
        )
      )
    );
  }

  @GetMapping(value = "/api/matches/demo/balls", produces = "application/json")
  StreamingResponseBody balls(@RequestParam(defaultValue = "0") long since) {
    long cutoff = historyLatest().seq;
    return out -> {
      var writer = json.getFactory().createGenerator(out);
      writer.writeStartObject();
      writer.writeArrayFieldStart("balls");
      long cursor = Math.max(0, since);
      while (cursor < cutoff) {
        long end = Math.min(cursor + 1024, cutoff);
        for (Match ball : history(cursor, end)) writer.writeObject(ball);
        cursor = end;
      }
      writer.writeEndArray();
      writer.writeEndObject();
      writer.flush();
    };
  }

  List<Match> history(long since, long end) {
    if (!archive) return recent(since, end);
    // Read hot rows first. If compaction commits between reads, deduplicate the overlap.
    var hot = recent(since, end);
    if (!hot.isEmpty() && hot.get(0).seq == since + 1) return hot;
    var result = new ArrayList<Match>();
    long boundary = hot.isEmpty() ? end : hot.get(0).seq - 1;
    db.query(
      "select packed from ball_pages where last_seq>? and first_seq<=? order by first_seq",
      (RowCallbackHandler) row -> {
        for (var ball : unpack(row.getBytes(1)))
          if (ball.seq > since && ball.seq <= boundary) result.add(ball);
      },
      since,
      boundary
    );
    result.addAll(hot);
    return result;
  }

  Match[] unpack(byte[] bytes) {
    try (var in = new GZIPInputStream(new ByteArrayInputStream(bytes))) {
      return json.readValue(in, Match[].class);
    } catch (IOException ex) {
      throw new UncheckedIOException(ex);
    }
  }

  @Scheduled(fixedDelay = 30000, initialDelay = 60000)
  public void compact() {
    if (!archive) return;
    long start = db.queryForObject(
      "select coalesce(min(seq),0) from balls",
      Long.class
    );
    if (start == 0 || historyLatest().seq - start < 2048) return;
    var page = recent(start - 1, start + 1023);
    if (page.size() != 1024) return;
    byte[] packed;
    try (var bytes = new ByteArrayOutputStream()) {
      try (var gzip = new GZIPOutputStream(bytes)) {
        json.writeValue(gzip, page);
      }
      packed = bytes.toByteArray();
    } catch (IOException ex) {
      throw new UncheckedIOException(ex);
    }
    if (
      !encode(page).equals(encode(unpack(packed)))
    ) throw new IllegalStateException("Replay verification failed");
    tx.executeWithoutResult(t -> {
      db.update(
        "insert into ball_pages(first_seq,last_seq,packed) values(?,?,?)",
        start,
        start + 1023,
        packed
      );
      if (
        db.update(
          "delete from balls where seq between ? and ?",
          start,
          start + 1023
        ) != 1024
      ) throw new IllegalStateException("Concurrent archive change");
    });
  }

  List<Match> recent(long since, long end) {
    return db.query(
      "select payload,commentary from balls where seq>? and seq<=? order by seq",
      (r, i) -> {
        Match m = decode(r.getString(1));
        if (r.getString(2) != null) m.commentary = r.getString(2);
        return m;
      },
      since,
      end
    );
  }

  @GetMapping("/api/matches/demo/leaderboard")
  Object board() {
    return Map.of(
      "leaderboard",
      db.query(
        "select nickname,sum(points) as pts from picks join fans using(email) where points is not null group by fans.email,nickname order by pts desc,nickname limit 50",
        (r, i) -> Map.of("name", r.getString(1), "points", r.getLong(2))
      )
    );
  }

  @Scheduled(initialDelay = 2400, fixedRate = 2400)
  public synchronized void deliver() {
    Match m = decode(encode(state));
    m.tick();
    String raw = encode(m);
    try {
      tx.executeWithoutResult(t -> {
        db.update("insert into balls(seq,payload) values(?,?)", m.seq, raw);
        if (m.closed) for (String b : Match.buckets)
          db.update(
            "update picks set points=? where innings=? and ov=? and bucket=?",
            Match.points(b, m.overRuns),
            m.innings,
            m.over,
            b
          );
      });
    } catch (org.springframework.dao.DuplicateKeyException conflict) {
      // During a rolling deploy the previous JVM may have committed first.
      // This transaction has rolled back, including any prediction awards.
      var missed = history(state.seq, Long.MAX_VALUE);
      if (missed.isEmpty()) throw conflict;
      for (Match committed : missed) {
        state = committed;
        broadcast(encode(committed));
        if (committed.closed) broadcast(
          encode(Map.of("type", "board", "data", board()))
        );
      }
      return;
    }
    state = m;
    broadcast(raw);
    if (m.wicket) Thread.startVirtualThread(() -> Push.notifyFans(db, m, json));
    if (m.ended) Thread.startVirtualThread(() -> {
      var recap = encode(
        Map.of(
          "type",
          "summary",
          "innings",
          m.innings,
          "highlights",
          Ai.summary(m)
        )
      );
      db.update(
        "insert into recaps(innings,payload) values(?,?)",
        m.innings,
        recap
      );
      broadcast(recap);
    });
    if (m.closed) broadcast(encode(Map.of("type", "board", "data", board())));
    Thread.startVirtualThread(() -> {
      String line = Ai.comment(m);
      if (line != null) {
        db.update("update balls set commentary=? where seq=?", line, m.seq);
        broadcast(
          encode(Map.of("type", "commentary", "seq", m.seq, "commentary", line))
        );
      }
    });
  }

  @GetMapping("/api/matches/demo/summary")
  com.fasterxml.jackson.databind.JsonNode summary() throws Exception {
    return json.readTree(
      db
        .queryForList(
          "select payload from recaps order by innings desc limit 1",
          String.class
        )
        .stream()
        .findFirst()
        .orElse("{}")
    );
  }

  record Pick(int innings, int over, String bucket) {}

  static boolean open(Match m, Pick p) {
    return m.ended || m.over == 20
      ? p.innings == m.innings + 1 && p.over == 1
      : p.innings == m.innings && p.over == m.over + 1;
  }

  @PostMapping("/api/matches/demo/predictions")
  synchronized Object predict(
    @RequestHeader(value = "Authorization", defaultValue = "") String token,
    @RequestBody Pick p
  ) {
    var fan = Accounts.authenticate(db, token);
    if (
      p.bucket == null || !Match.buckets.contains(p.bucket)
    ) throw new ResponseStatusException(BAD_REQUEST);
    if (!open(state, p)) throw new ResponseStatusException(CONFLICT);
    db.update(
      "insert into picks(innings,ov,email,bucket) values(?,?,?,?)",
      p.innings,
      p.over,
      fan.email(),
      p.bucket
    );
    return p;
  }

  @PostMapping("/api/matches/demo/simulate")
  Object simulate(
    @RequestHeader(value = "Authorization", defaultValue = "") String token
  ) {
    if (
      !Accounts.authenticate(db, token).role().equals("admin")
    ) throw new ResponseStatusException(FORBIDDEN);
    deliver();
    return matches();
  }

  @PostMapping("/api/matches/demo/ask")
  Object ask(@RequestBody Map<String, String> body) {
    String q = Accounts.field(body, "question", 240);
    Match m = historyLatest();
    return Map.of("answer", Ai.answer(q, m), "seq", m.seq);
  }

  synchronized Match historyLatest() {
    return state;
  }

  public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
    var handler = registry.addHandler(this, "/ws");
    String origin = Push.frontendOrigin();
    if (origin != null && !origin.isBlank()) handler.setAllowedOrigins(origin);
  }

  record Peer(WebSocketSession session, BlockingQueue<String> queue) {}

  void broadcast(String raw) {
    for (Peer p : peers)
      if (!p.queue.offer(raw)) {
        peers.remove(p);
        Thread.startVirtualThread(() -> close(p.session));
      }
  }

  void close(WebSocketSession s) {
    try {
      s.close();
    } catch (Exception ignored) {}
  }

  @Override
  public void afterConnectionEstablished(WebSocketSession s) {
    var params = UriComponentsBuilder.fromUri(s.getUri())
      .build()
      .getQueryParams();
    if (!"demo".equals(params.getFirst("matchId"))) {
      close(s);
      return;
    }
    long from = Long.parseLong(
      Optional.ofNullable(params.getFirst("since")).orElse("0")
    );
    Peer p = new Peer(s, new ArrayBlockingQueue<>(512));
    long cutoff;
    synchronized (this) {
      cutoff = state.seq;
      peers.add(p);
    }
    Thread.startVirtualThread(() -> {
      try {
        for (
          long i = Math.max(0, from);
          i < cutoff && s.isOpen();
          i += 256
        ) for (Match b : history(i, Math.min(i + 256, cutoff)))
          s.sendMessage(new TextMessage(encode(b)));
        while (s.isOpen()) {
          String msg = p.queue.poll(15, TimeUnit.SECONDS);
          s.sendMessage(msg == null ? new PingMessage() : new TextMessage(msg));
        }
      } catch (Exception ignored) {
      } finally {
        peers.remove(p);
        close(s);
      }
    });
  }

  @Override
  public void afterConnectionClosed(WebSocketSession s, CloseStatus status) {
    peers.removeIf(p -> p.session == s);
  }
}
