package live;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class MatchTest {

  @Test
  void wideAndStrike() {
    Match m = new Match();
    m.play(-2);
    assertEquals(0, m.legal);
    m.play(1);
    assertEquals(1, m.striker);
    for (int i = 0; i < 5; i++) m.play(0);
    assertTrue(m.closed);
    assertEquals(2, m.overRuns);
    assertEquals(2, m.runRate);
    m.play(-2);
    assertFalse(m.closed);
    assertEquals(1, m.overRuns);
  }

  @Test
  void chaseAndRestart() {
    Match m = new Match();
    for (int i = 0; i < 10; i++) m.play(-1);
    assertTrue(m.ended);
    m.play(1);
    assertEquals(1, m.target);
    assertTrue(m.ended);
    m.play(4);
    assertEquals(3, m.innings);
    assertEquals(4, m.score);
    assertEquals(12, m.seq);
  }

  @Test
  void points() {
    assertEquals(10, Match.points("0-5", 5));
    assertEquals(3, Match.points("0-5", 6));
    assertEquals(0, Match.points("11+", 5));
    assertEquals(10, Match.points("6-10", 10));
  }
}
