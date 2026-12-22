package live;

import java.util.*;
import java.util.concurrent.ThreadLocalRandom;

class Match {

  static final String[][] teams = {
    {
      "S. Gill",
      "Y. Jaiswal",
      "S. Yadav",
      "T. Varma",
      "H. Pandya",
      "R. Singh",
      "A. Patel",
      "K. Yadav",
      "J. Bumrah",
      "A. Singh",
      "M. Siraj",
    },
    {
      "T. Head",
      "M. Marsh",
      "J. Inglis",
      "G. Maxwell",
      "T. David",
      "M. Stoinis",
      "M. Wade",
      "P. Cummins",
      "M. Starc",
      "A. Zampa",
      "J. Hazlewood",
    },
  };
  static final List<String> buckets = List.of("0-5", "6-10", "11+");

  static int bucket(int runs) {
    return runs <= 5 ? 0 : runs <= 10 ? 1 : 2;
  }

  static int points(String pick, int runs) {
    return switch (Math.abs(buckets.indexOf(pick) - bucket(runs))) {
      case 0 -> 10;
      case 1 -> 3;
      default -> 0;
    };
  }

  public Integer shotAngle;
  public long seq, stamp;
  public int innings = 1,
    legal,
    score,
    wickets,
    overRuns,
    striker,
    partner = 1,
    target,
    over = 1,
    runs;
  public boolean wicket, wide, ended, closed;
  public String type = "ball",
    batter,
    bowler,
    overs = "0.0",
    commentary;
  public int[] totals = new int[11],
    faced = new int[11];
  public double runRate;
  public List<String> highlights;

  String[] lineup() {
    return teams[(innings - 1) % 2];
  }

  String leader() {
    int top = 0;
    for (int i = 1; i < 11; i++) if (totals[i] > totals[top]) top = i;
    return lineup()[top] + " with " + totals[top] + " runs";
  }

  void swap() {
    int t = striker;
    striker = partner;
    partner = t;
  }

  void tick() {
    int[] outcomes = {
      0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 4, 4, 4, 6, 6, -1, -2,
    };
    play(outcomes[ThreadLocalRandom.current().nextInt(outcomes.length)]);
  }

  void play(int value) {
    if (ended) {
      innings++;
      target = innings % 2 == 0 ? score + 1 : 0;
      score = wickets = legal = striker = 0;
      partner = 1;
      totals = new int[11];
      faced = new int[11];
      highlights = null;
    }
    if (closed) overRuns = 0;
    seq++;
    stamp = System.currentTimeMillis();
    over = legal / 6 + 1;
    wide = value == -2;
    wicket = value == -1;
    runs = wide ? 1 : Math.max(value, 0);
    shotAngle =
      !wide && runs > 0 ? ThreadLocalRandom.current().nextInt(360) : null;
    batter = lineup()[striker];
    bowler = teams[innings % 2][7 + ((over - 1) % 4)];
    score += runs;
    overRuns += runs;
    if (!wide) {
      legal++;
      faced[striker]++;
      totals[striker] += runs;
      if (wicket && ++wickets < 10) striker = wickets + 1;
      if (runs % 2 == 1) swap();
      if (legal % 6 == 0) swap();
    }
    overs = legal / 6 + "." + (legal % 6);
    runRate = legal == 0 ? 0 : Math.round((600.0 * score) / legal) / 100.0;
    ended = wickets == 10 || legal == 120 || (target > 0 && score >= target);
    closed = ended || (!wide && legal % 6 == 0);
    commentary =
      bowler +
      " to " +
      batter +
      " — " +
      (wide
        ? "wide, one extra."
        : wicket
          ? "OUT! A wicket falls."
          : switch (runs) {
              case 0 -> "dot ball.";
              case 4 -> "FOUR! A boundary.";
              case 6 -> "SIX! Over the rope.";
              case 1 -> "a single.";
              default -> runs + " runs.";
            });
    if (ended) highlights = List.of(
      "Final score " + score + "/" + wickets,
      "Leading batter " + leader(),
      "Run rate " + runRate
    );
  }
}
