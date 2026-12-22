package live;

import static org.junit.jupiter.api.Assertions.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.*;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.transaction.support.TransactionTemplate;

class ContractTest {

  @Test
  void adminDeliveryAndAwards() {
    var data = new DriverManagerDataSource(
      "jdbc:h2:mem:contract;MODE=MySQL;DB_CLOSE_DELAY=-1",
      "sa",
      ""
    );
    new ResourceDatabasePopulator(new ClassPathResource("schema.sql")).execute(
      data
    );
    var db = new JdbcTemplate(data);
    var app = new App(
      db,
      new ObjectMapper(),
      new TransactionTemplate(new DataSourceTransactionManager(data))
    );
    app.state = new Match();
    app.state.play(4);
    db.update(
      "insert into fans values('admin@example.org','Umpire','unused','admin')"
    );
    db.update(
      "insert into sessions values(?,?,?)",
      Accounts.digest("test"),
      "admin@example.org",
      Long.MAX_VALUE
    );
    app.predict("Bearer test", new App.Pick(1, 2, "6-10"));
    for (
      int i = 0;
      i < 64 && !(app.state.closed && app.state.over == 2);
      i++
    ) app.simulate("Bearer test");
    assertEquals(2, app.state.over);
    assertTrue(app.state.closed);
    assertEquals(
      Match.points("6-10", app.state.overRuns),
      db.queryForObject("select points from picks", Integer.class)
    );
    assertTrue(app.encode(app.board()).contains("Umpire"));
    var restored = new App(db, app.json, app.tx);
    restored.start();
    assertEquals(app.state.seq, restored.state.seq);
    assertEquals(app.state.score, restored.state.score);
    app.deliver();
    restored.deliver();
    assertEquals(app.state.seq, restored.state.seq);
    assertEquals(app.state.stamp, restored.state.stamp);
    restored.deliver();
    assertEquals(app.state.seq + 1, restored.state.seq);
    var stadium = new Stadium(app);
    db.update("update picks set points=10");
    for (int i = 3; i <= 6; i++) db.update(
      "insert into picks values(1,?,'admin@example.org','6-10',10)", i
    );
    app.state.over = 6;
    app.state.closed = true;
    var stats = (Map<?, ?>) stadium.awards("Bearer test");
    assertEquals(5, stats.get("streak"));
    assertEquals(1, stats.get("rank"));
    assertEquals(5, stats.get("attempts"));
    assertEquals(1, stats.get("first"));
    assertEquals(0, stats.get("wins"));
    app.state.innings = 3;
    stats = (Map<?, ?>) stadium.awards("Bearer test");
    assertEquals(0, stats.get("streak"));
    assertEquals(5, stats.get("best"));
    assertEquals(1, stats.get("wins"));
    var shot = new Match();
    shot.play(6);
    assertTrue(shot.shotAngle >= 0 && shot.shotAngle < 360);
    shot.play(-2);
    assertNull(shot.shotAngle);
  }
}
