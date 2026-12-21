# How Krikbuzz Live works

## Real scores and historical results

The browser requests GET /api/cricket/card/{series}/{match} from the same origin. Both path components must be slug and ID pairs. The adapter fixes the upstream hostname and maps innings to typed score fields and table rows. The React dialog displays the data in place. Four locks bound simultaneous scorecard fetches. Finished scorecards are cached for a day and active ones for 30 seconds.

GET /api/cricket/live and GET /api/cricket/history?date=YYYY-MM-DD return scoreboard summaries from public ESPNcricinfo listings. History defaults to the current Indian date and returns the source's results window. The Java controller validates the date and coalesces requests behind separate live and results locks. The Node adapter receives the validated date and extracts only the scoreboard fields. A bounded server cache shares live results for 30 seconds, today's history for three minutes and past windows for one day. The browser keeps the most recent default windows for offline reads. A failed refresh displays an availability warning. A checked timestamp measures retrieval time, not the age of the original score.

Outside /#demo the UI shows real fixtures. Each scorecard can include up to 24 recent delivery records. The browser formats factual descriptions and answers supported questions locally. It polls chat every three seconds. The fans API validates the fixture against its scorecard and keys chat and picks by fixture ID. Real prediction windows follow the latest published over. Leaderboards recompute points from completed over totals on read. Delayed coverage means a prediction may lock after the physical delivery. No over log means no predictions. Real matches have no guaranteed ball-level replay.

The /#demo React screen caches up to 200 deliveries locally. A new fan requests the latest 40 and returning fans replay from the last saved sequence. Only contiguous delivery events advance the cursor. A stalled socket reconnects. Chat and rankings refresh on connect.

## One ordered writer

Every 2.4 seconds the Spring scheduler calls the same synchronized delivery method as an authorized admin for the demo. It copies the last committed snapshot, applies one outcome and commits the new ball and any prediction awards together. The snapshot includes batter arrays, the legal count and the chase target. A restart loads the greatest sequence. No sequence resets when a game loops.

Innings are numbered continuously from 1. Odd innings are India batting first, even innings are Australia chasing. Overs are 1-based. A wide adds a run without advancing the legal count or changing strike. The simulator uses dots, singles, twos, boundaries, wickets and wides. Ten wickets, 120 legal balls or reaching the target ends an innings. This is a simplified T20 simulation.

## Replay without a gap

GET /api/matches/demo/balls?since=N returns all stored balls with seq greater than N. A returning API client sends its last sequence to /ws?matchId=demo&since=N.

The hub adds a queue and reads the committed cutoff while holding the writer lock. The connection's virtual thread reads (N, cutoff] in pages of 256 and then drains the live queue. Broadcast never waits for network writes. A queue over 512 messages closes that connection so it can replay. Chat and commentary are auxiliary messages. Only balls advance the cursor. Chat refreshes the latest 50 messages on reconnect.

## Predictions and identity

BCrypt hashes passwords. The API returns a 256-bit opaque token, stores its SHA-256 digest and looks up the current role on each protected request. Expiry is 24 hours. Online sign-out requests token revocation and clears browser state. Use TLS and protect against XSS because the token is stored in local storage.

The next over opens during the current over. During over 20 or after an innings ends, over one of the following innings is available. The same lock serializes picks and deliveries, including a wide opening the over. A composite primary key rejects repeats. At the end of each over, including a truncated final over, buckets earn 10, 3 or 0. The leaderboard aggregates across demo innings. Chat limits successful posts in a rolling ten-second window per account.

## AI boundary

A separate virtual thread requests a line from the outcome alone. Fans get a template immediately and a commentary update keyed by sequence if the provider responds. The model selects between outcome-specific verified lines. Unrecognized model responses leave the immediate factual line intact. It never changes stats. The three end-of-innings highlights are calculated locally, ordered by the model and saved in recaps.

Ask reads the committed snapshot. The model selects an intent, never a number. Java computes answers from totals, wickets, rate, target and last delivery. Unknown intents return a refusal. Ambiguous questions can still be misclassified. Top scorer refers to this innings, with ties broken by lineup order. Chat applies local abuse checks then requires a SAFE response when configured.

## At 100,000 fans

The default profile uses one JVM. The scale overlay distributes sockets across two Redis subscribers. File descriptor limits, TLS, memory and outbound bandwidth will become bottlenecks. A 1 KB ball every 2.4 seconds to 100,000 sockets is roughly 42 MB/s before overhead. Chat multiplies this cost. The public unbounded history route, aggregate leaderboard, expired sessions and LLM quota also need attention.

Before horizontal scaling, elect a single writer, publish committed events through a transactional outbox and Redis Streams, and give each hub a cursor with database gap recovery. Move rate limits to atomic shared counters, materialize rankings, cache recent pages, partition history and add admission limits for AI and authentication. The optional Redis bridge currently relies on reconnect for gap repair. Web Push runs in a separate Node worker per wicket.
