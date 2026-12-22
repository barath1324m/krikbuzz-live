package live;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class ScoresTest {

  @Test
  void liveAndScheduledScores() throws Exception {
    var raw = (com.fasterxml.jackson.databind.node.ObjectNode) Ai.json.readTree(
      """
      {"id":"game","series":"IPL","dateTimeGMT":"2026-05-31T14:00:00","ms":"fixture","t1":"Gujarat Titans [GT]","t2":"Royal Challengers Bengaluru [RCB]"}
      """
    );
    var schedule = Scores.compact(raw);
    assertTrue(schedule.path("scheduled").asBoolean());
    assertEquals("2026-05-31T14:00:00Z", schedule.path("start").asText());
    raw.put("ms", "live").put("t1s", "99/3 (12.5 Ov)");
    var current = Scores.compact(raw);
    assertFalse(current.path("scheduled").asBoolean());
    assertEquals(77, current.at("/innings/0/balls").asInt());
    Scores.observations(null, current);
    var later = Scores.compact(raw.put("t1s", "116/4 (14.3 Ov)"));
    Scores.observations(current, later);
    assertEquals(2, later.at("/innings/0/samples").size());
    assertEquals(17, later.at("/innings/0/samples/1/runs").asInt());
    assertTrue(later.at("/innings/0/samples/1/wicket").asBoolean());
    assertEquals("GT", current.at("/teams/0/short").asText());
    assertEquals(180000, Scores.interval(true, false, true, 1));
    assertEquals(300000, Scores.interval(true, false, false, 1));
    assertTrue(Scores.interval(true, false, true, 80) > 300000);
  }

  @Test
  void budgetSurvivesRestart() {
    var db = new org.springframework.jdbc.core.JdbcTemplate(
      new org.springframework.jdbc.datasource.DriverManagerDataSource(
        "jdbc:h2:mem:budget;MODE=MySQL;DB_CLOSE_DELAY=-1",
        "sa",
        ""
      )
    );
    var a = new Scores(db, new ScoreStream());
    a.init();
    assertTrue(a.reserve("list", 100, 1));
    var b = new Scores(db, new ScoreStream());
    b.init();
    assertFalse(b.reserve("list", 101, 1));
    assertTrue(b.reserve("list", 86400101, 1));
  }

  @Test
  void detailedScorecard() throws Exception {
    var game = Ai.json.readTree(
      """
      {"id":"same","score":[{"inning":"India Inning 1","r":12,"w":0,"o":1.2}]}
      """
    );
    var provider = Ai.json.readTree(
      """
      {"id":"same","scorecard":[{"inning":"India Inning 1","batting":[{"batsman":{"name":"Gill"},"r":10,"b":8,"4s":2,"6s":0,"sr":125,"dismissal-text":"not out"}],"bowling":[{"bowler":{"name":"Starc"},"o":1.2,"r":12,"w":0,"eco":9}]}]}
      """
    );
    var i = Scores.playerCard(game, provider).at("/innings/0");
    assertEquals("Gill", i.at("/bat/0/0").asText());
    assertEquals(10, i.at("/bat/0/1").asInt());
    assertEquals("Starc", i.at("/bowl/0/0").asText());
    assertEquals(2, i.get("extras").asInt());
    assertEquals(8, i.get("balls").asInt());
    assertThrows(IllegalArgumentException.class, () ->
      Scores.playerCard(game, game)
    );
  }

  @Test
  void multiInnings() throws Exception {
    var m = Ai.json.readTree(
      """
      {"teams":["India","Australia"],"score":[{"inning":"India Inning 1","r":123,"w":4,"o":18.2},{"inning":"Australia Inning 1","r":90,"w":8,"o":12},{"inning":"India Inning 2","r":5,"w":0,"o":1}]}
      """
    );
    var teams = Ai.json.valueToTree(Scores.convert(m)).get("teams");
    assertEquals(
      "123/4 (18.2 ov) & 5/0 (1 ov)",
      teams.get(0).get("score").asText()
    );
    assertEquals("90/8 (12 ov)", teams.get(1).get("score").asText());
  }
}
