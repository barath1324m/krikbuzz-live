package live;

import java.util.*;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/matches/demo")
class Stadium {

  final App hub;

  Stadium(App hub) {
    this.hub = hub;
  }

  @GetMapping("/pulse")
  Object pulse() {
    return Map.of(
      "fans",
      hub.peers.size(),
      "time",
      System.currentTimeMillis(),
      "teams",
      Match.teams
    );
  }

  @GetMapping("/awards")
  Object awards(
    @RequestHeader(value = "Authorization", defaultValue = "") String token
  ) {
    var email = Accounts.authenticate(hub.db, token).email();
    var picks = hub.db.query(
      "select innings,ov,points from picks where email=? and points is not null order by innings,ov",
      (r, i) -> new int[] { r.getInt(1), r.getInt(2), r.getInt(3) },
      email
    );
    int best = 0,
      streak = 0,
      last = 0,
      hits = 0;
    for (var p : picks) {
      int n = p[0] * 20 + p[1];
      if (n != last + 1) streak = 0;
      if (p[2] == 10) {
        streak++;
        hits++;
      } else streak = 0;
      best = Math.max(best, streak);
      last = n;
    }
    int complete;
    synchronized (hub) {
      var m = hub.state;
      complete = m.innings - (m.ended ? 0 : 1);
      if (last < m.innings * 20 + m.over - (m.closed ? 0 : 1)) streak = 0;
    }
    var wins = hub.db.queryForObject(
      """
      select count(*) from (
        select email, sum(points) as total, rank() over(partition by floor((innings-1)/2.0) order by sum(points) desc) as place
        from picks where innings<=? and points is not null group by floor((innings-1)/2.0),email
      ) results where email=? and place=1 and total>0
      """,
      Integer.class,
      complete - (complete % 2),
      email
    );
    var first = hub.db.queryForObject(
      """
      select count(*) from (select email, sum(points) as total, rank() over(order by sum(points) desc) as place
      from picks where points is not null group by email) results where email=? and place=1 and total>0
      """,
      Integer.class,
      email
    );
    var rank = hub.db.queryForObject(
      """
      select coalesce(max(place),0) from (select email, rank() over(order by sum(points) desc) as place
      from picks where points is not null group by email) results where email=?
      """,
      Integer.class,
      email
    );
    return Map.of(
      "rank",
      rank,
      "attempts",
      picks.size(),
      "best",
      best,
      "streak",
      streak,
      "hits",
      hits,
      "wins",
      wins,
      "first",
      first
    );
  }

  private long analyzed = -1;
  private Map<String, Object> insight = Map.of();

  @GetMapping("/turn")
  synchronized Object turn() {
    long seq;
    synchronized (hub) {
      seq = hub.state.seq;
    }
    if (analyzed >= 0 && seq >= analyzed) {
      synchronized (hub) {
        if (
          Objects.equals(
            insight.get("innings"),
            hub.state.innings - (hub.state.ended ? 0 : 1)
          )
        ) return insight;
      }
    }
    var recent = hub.history(Math.max(0, seq - 300), seq);
    var end = recent
      .stream()
      .filter(b -> b.ended)
      .reduce((a, b) -> b)
      .orElse(null);
    if (end == null) return Map.of();
    if (end.seq == analyzed) return insight;
    var events = recent
      .stream()
      .filter(
        b -> b.innings == end.innings && (b.wicket || b.runs >= 4 || b.ended)
      )
      .sorted(
        Comparator.comparingInt((Match b) -> b.wicket ? 10 : b.runs)
          .reversed()
          .thenComparingLong(b -> -b.seq)
      )
      .limit(9)
      .map(
        b ->
          "Over " +
          b.overs +
          " · " +
          b.bowler +
          " to " +
          b.batter +
          " · " +
          (b.wicket ? "wicket" : b.wide ? "wide" : b.runs + " runs") +
          " · " +
          b.score +
          "/" +
          b.wickets
      )
      .toList();
    String choice = Ai.classify(
      "Choose the most decisive moment in this cricket innings. Return only one zero-based index digit.",
      "Target " +
        end.target +
        " Final " +
        end.score +
        "/" +
        end.wickets +
        " Events " +
        events
    );
    boolean ai =
      choice.matches("[0-8]") && Integer.parseInt(choice) < events.size();
    insight = Map.of(
      "innings",
      end.innings,
      "ai",
      ai,
      "text",
      events.get(ai ? Integer.parseInt(choice) : 0)
    );
    analyzed = end.seq;
    return insight;
  }
}
