package live;

import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.*;
import org.springframework.web.socket.config.annotation.*;
import org.springframework.web.socket.handler.TextWebSocketHandler;

@Component
class ScoreStream extends TextWebSocketHandler implements WebSocketConfigurer {

  final Set<WebSocketSession> fans = ConcurrentHashMap.newKeySet();

  public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
    var handler = registry.addHandler(this, "/ws/scores");
    String origin = Push.frontendOrigin();
    if (origin != null && !origin.isBlank()) handler.setAllowedOrigins(origin);
  }

  public void afterConnectionEstablished(WebSocketSession s) {
    fans.add(s);
  }

  public void afterConnectionClosed(WebSocketSession s, CloseStatus status) {
    fans.remove(s);
  }

  void send(String message) {
    for (var s : fans)
      Thread.startVirtualThread(() -> {
        try {
          synchronized (s) {
            if (s.isOpen()) s.sendMessage(new TextMessage(message));
          }
        } catch (Exception e) {
          fans.remove(s);
          try {
            s.close();
          } catch (Exception ignored) {}
        }
      });
  }
}
