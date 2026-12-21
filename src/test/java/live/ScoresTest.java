package live;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class ScoresTest {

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
