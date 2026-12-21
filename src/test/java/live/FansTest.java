package live;

import static org.junit.jupiter.api.Assertions.assertEquals;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;

class FansTest {

  @Test
  void publishedOverControlsPredictions() throws Exception {
    ObjectNode card = (ObjectNode) new ObjectMapper().readTree(
      """
      {"finished":false,"coverage":"live","innings":[
      {"current":true,"limit":120,"perOver":6,"oversLog":[[19,3,0,150,3,false]]}]}
      """
    );
    assertEquals(20, Fans.next(card));
    card.put("finished", true);
    assertEquals(0, Fans.next(card));
    card.put("finished", false).put("coverage", "unavailable");
    assertEquals(0, Fans.next(card));
    card.put("coverage", "live");
    ((ObjectNode) card.path("innings").get(0))
      .putArray("oversLog")
      .addArray()
      .add(20);
    assertEquals(0, Fans.next(card));
  }
}
