package live;

import java.net.*;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@RestController
class Voice {

  private final App app;

  Voice(App app) {
    this.app = app;
  }

  private final Deque<Long> calls = new ArrayDeque<>();

  synchronized void limit() {
    long now = System.currentTimeMillis();
    while (!calls.isEmpty() && calls.peekFirst() < now - 60000)
      calls.removeFirst();
    if (calls.size() >= 6) throw new ResponseStatusException(
      HttpStatus.TOO_MANY_REQUESTS
    );
    calls.addLast(now);
  }

  @GetMapping("/api/voice")
  Object available() {
    return Map.of("enabled", Ai.groq);
  }

  @PostMapping("/api/voice")
  Object transcribe(
    @RequestHeader("Authorization") String token,
    @RequestParam("audio") MultipartFile file
  ) throws Exception {
    Accounts.authenticate(app.db, token);
    if (!Ai.groq) throw new ResponseStatusException(
      HttpStatus.SERVICE_UNAVAILABLE
    );
    if (
      file.isEmpty() || file.getSize() > 512000
    ) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    limit();
    String boundary = "Krik" + UUID.randomUUID();
    String format = switch (
      Objects.toString(file.getContentType(), "").split(";")[0]
    ) {
      case "audio/mp4" -> "mp4";
      case "audio/wav", "audio/x-wav" -> "wav";
      default -> "webm";
    };
    String start =
      "--" +
      boundary +
      "\r\nContent-Disposition: form-data; name=\"model\"\r\n\r\nwhisper-large-v3-turbo\r\n--" +
      boundary +
      "\r\nContent-Disposition: form-data; name=\"file\"; filename=\"question." +
      format +
      "\"\r\nContent-Type: audio/" +
      format +
      "\r\n\r\n";
    var req = HttpRequest.newBuilder(
      URI.create("https://api.groq.com/openai/v1/audio/transcriptions")
    )
      .timeout(Duration.ofSeconds(15))
      .header("Authorization", "Bearer " + Ai.key)
      .header("Content-Type", "multipart/form-data; boundary=" + boundary)
      .POST(
        HttpRequest.BodyPublishers.ofByteArrays(
          List.of(
            start.getBytes(StandardCharsets.UTF_8),
            file.getBytes(),
            ("\r\n--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8)
          )
        )
      )
      .build();
    var res = Ai.http.send(req, HttpResponse.BodyHandlers.ofString());
    String question = Ai.json.readTree(res.body()).path("text").asText().trim();
    if (
      res.statusCode() != 200 || question.isBlank() || question.length() > 240
    ) throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY);
    return Map.of(
      "question",
      question,
      "answer",
      Ai.answer(question, app.historyLatest())
    );
  }
}
