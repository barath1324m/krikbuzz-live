package live;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.springframework.http.HttpStatus.*;

import java.security.*;
import java.util.*;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RestControllerAdvice
class Accounts {

  final JdbcTemplate db;
  final App hub;
  final BCryptPasswordEncoder bcrypt = new BCryptPasswordEncoder(12);

  Accounts(JdbcTemplate db, App hub) {
    this.db = db;
    this.hub = hub;
  }

  record User(String email, String name, String role) {}

  record Login(User user, String hash) {}

  @ExceptionHandler(DuplicateKeyException.class)
  @ResponseStatus(CONFLICT)
  Map<String, String> conflict() {
    return Map.of("error", "Already registered or submitted");
  }

  static String field(Map<String, String> data, String key, int limit) {
    String s = data.get(key);
    if (
      s == null || s.isBlank() || s.length() > limit
    ) throw new ResponseStatusException(BAD_REQUEST);
    return s.trim();
  }

  static String digest(String token) {
    try {
      return HexFormat.of().formatHex(
        MessageDigest.getInstance("SHA-256").digest(token.getBytes(UTF_8))
      );
    } catch (Exception e) {
      throw new IllegalStateException(e);
    }
  }

  static User authenticate(JdbcTemplate db, String header) {
    if (!header.startsWith("Bearer ")) throw new ResponseStatusException(
      UNAUTHORIZED
    );
    return db
      .query(
        "select fans.email,nickname,privilege from fans join sessions using(email) where digest=? and expiry>?",
        (r, i) -> new User(r.getString(1), r.getString(2), r.getString(3)),
        digest(header.substring(7)),
        System.currentTimeMillis()
      )
      .stream()
      .findFirst()
      .orElseThrow(() -> new ResponseStatusException(UNAUTHORIZED));
  }

  @PostMapping("/api/auth/{mode:signup|login}")
  Object auth(
    @PathVariable String mode,
    @RequestBody Map<String, String> body
  ) {
    String email = field(body, "email", 190).toLowerCase(Locale.ROOT),
      pw = body.get("password");
    if (
      !email.matches("[^ @]+@[^ @]+[.][^ @]+") ||
      pw == null ||
      pw.length() < 8 ||
      pw.getBytes(UTF_8).length > 72
    ) throw new ResponseStatusException(BAD_REQUEST);
    User user;
    if (mode.equals("signup")) {
      String name = field(body, "name", 40);
      db.update(
        "insert into fans values(?,?,?,?)",
        email,
        name,
        bcrypt.encode(pw),
        "fan"
      );
      user = new User(email, name, "fan");
    } else {
      var login = db
        .query(
          "select nickname,privilege,hashpw from fans where email=?",
          (r, i) ->
            new Login(
              new User(email, r.getString(1), r.getString(2)),
              r.getString(3)
            ),
          email
        )
        .stream()
        .findFirst()
        .orElseThrow(() -> new ResponseStatusException(UNAUTHORIZED));
      if (!bcrypt.matches(pw, login.hash)) throw new ResponseStatusException(
        UNAUTHORIZED
      );
      user = login.user;
    }
    byte[] random = new byte[32];
    new SecureRandom().nextBytes(random);
    String token = HexFormat.of().formatHex(random);
    db.update(
      "insert into sessions values(?,?,?)",
      digest(token),
      email,
      System.currentTimeMillis() + 86400000
    );
    return Map.of("token", token, "user", user);
  }

  @PostMapping("/api/auth/logout")
  Object logout(@RequestHeader("Authorization") String token) {
    authenticate(db, token);
    db.update(
      "delete from sessions where digest=?",
      digest(token.substring(7))
    );
    return Map.of("ok", true);
  }

  record Message(String type, String name, String text, long stamp) {}

  @GetMapping("/api/matches/demo/chat")
  Object recent() {
    var rows = db.query(
      "select nickname,body,stamp from chat order by id desc limit 50",
      (r, i) ->
        new Message("chat", r.getString(1), r.getString(2), r.getLong(3))
    );
    Collections.reverse(rows);
    return Map.of("messages", rows);
  }

  @PostMapping("/api/matches/demo/chat")
  Object chat(
    @RequestHeader(value = "Authorization", defaultValue = "") String token,
    @RequestBody Map<String, String> body
  ) {
    User user = authenticate(db, token);
    String text = field(body, "text", 300);
    if (Ai.abusive(text)) throw new ResponseStatusException(
      UNPROCESSABLE_ENTITY
    );
    synchronized (this) {
      long time = System.currentTimeMillis();
      if (
        db.queryForObject(
          "select count(*) from chat where email=? and stamp>?",
          Integer.class,
          user.email,
          time - 10000
        ) >= 5
      ) throw new ResponseStatusException(TOO_MANY_REQUESTS);
      var msg = new Message("chat", user.name, text, time);
      db.update(
        "insert into chat(email,nickname,body,stamp) values(?,?,?,?)",
        user.email,
        user.name,
        text,
        time
      );
      hub.broadcast(hub.encode(msg));
      return msg;
    }
  }
}
