package live;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class ScoresTest {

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
