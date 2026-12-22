# Krikbuzz Live

Home features a stadium scoreboard, team badges and player portraits from the score provider. Use the star on a match to save it on this device. The menu opens live scores, history, saved matches and highlights. Match cards play a local animated recap generated from available stats. Broadcast footage appears only for matched official YouTube clips. The curated fixture IDs in Home.jsx supplement highlight links supplied by the feed. Embeds depend on the publisher's availability and geographic restrictions.

The home screen shows real cricket scores. Open **Match history** to search by team, series, format or venue. Change **Through** to browse an earlier period. Select **Match details** or **Full scorecard** for lineups, batting, bowling, wickets, partnerships, over graphs and recent deliveries. Availability varies by fixture. Real match chat, rankings and predictions use separate rooms for each fixture. Ask the match answers supported questions from the selected innings. Select Live demo or open /#demo to watch the simulated India vs Australia T20, predict, chat, ask questions and see the live leaderboard.

## Real matches and replays

Open `/#schedule` for upcoming fixtures in India time and calendar downloads. CricketData supplies a rolling schedule, supplemented by a dated ESPNcricinfo snapshot in `public/calendar.json`. Check fixture changes with the organiser. Open `/#ipl` for the 2026 season. These replays use adapted [Cricsheet match data](https://cricsheet.org/) under the [ODC Attribution License](public/ipl/LICENSE.txt). To rebuild the season, download [the IPL archive](https://cricsheet.org/downloads/ipl_json.zip) into `target/ipl.zip`, then run `python build-ipl.py`. Run `node sync-cards.mjs` to supplement recent results with uniquely matched, completed scorecards.

Set `CRICKET_API_KEY` on the backend only. The server shares one CricketData feed across viewers, saves score observations and sends refreshed snapshots on `/ws/scores`. A rolling daily budget reserves 86 requests for listings, five for supplementary matches and nine for player cards. The first live checks target three minutes for IPL or India and five minutes for other games. Checks slow down as calls run low. The upstream feed can itself be delayed. An open viewer or a request is required for refresh. Server restarts retain the budget and latest feed in `score_budget` and `score_cache`.

The Stadium tab replays recorded balls, published overs or observed totals, depending on coverage. It estimates chase chances only for a known target and limited overs. Real wicket alerts require an open match. Picks require a live over log. No shot directions are generated for real matches.

ESPNcricinfo public listings remain a fallback via a server-side Node 24 adapter. Keep node on the server PATH, including when running the JAR. The Dockerfile includes it. Clients also check the shared cache every 31 seconds, and the source may have additional delay. This unofficial integration depends on its page structure and availability. Verify data redistribution permissions or replace the adapter with a licensed feed before public deployment.

## Run with Docker Compose

Create an untracked .env with a long random DB_PASSWORD and optionally LLM_KEY, LLM_MODEL and LLM_URL. Run `docker compose up --build`. Open http://localhost:8181. The MySQL volume survives container restarts. Only the app port is published.

## Run locally

Use Java 21+, Maven 3.9+ and Node 24. From PowerShell run

```powershell
npm ci
npm run build
mvn package
java -jar target/krikbuzz-1-exec.jar --spring.profiles.active=local --server.port=8181
```

The local profile uses H2 in ./data. For MySQL, create an empty krikbuzz database and grant a dedicated user access only to that database. Set DB_URL, DB_USER and DB_PASSWORD and omit the local profile. Defaults use jdbc:mysql://localhost:3306/krikbuzz and user krikbuzz. Schema setup runs on startup. For frontend development run npm run dev alongside port 8181. Use the packaged build for offline testing.

Sign up with an email, display name and password of at least eight characters. New accounts are fans. To provision an admin, verify the account owner and run the following in your private database with their actual address.

```sql
UPDATE fans SET privilege='admin' WHERE email='verified-owner@example.org';
```

## AI settings

Configure an OpenAI-compatible chat completions endpoint with LLM_KEY. LLM_URL defaults to https://api.openai.com/v1/chat/completions and LLM_MODEL defaults to gpt-4o-mini. Use a model that supports temperature and max_tokens. The provider receives the delivery outcome, submitted question or chat text. Review its data policy and budget before launch. At 2.4 seconds per delivery, commentary can use 36,000 calls per day.

Without a key the app uses factual templates, keyword intent matching and a basic abuse filter. These are degraded modes. With a key, chat rejects messages when moderation is unavailable. Check live provider availability before judging.

## Verify

- `mvn test` checks scoring, over transitions, strike changes and innings rollover.
- With the server running set `$env:BASE='http://localhost:8181'` and run `npm test`. This creates a fan and posts predictions and chat. Use a test database. The socket test expects clocks in sync and no other simulator triggers.
- `npx playwright test ui.spec.mjs` uses installed Edge and the same BASE to check layouts, scorecard questions, account creation and chat. Use a test database.
- `npx playwright test scores.spec.mjs` checks live listings and historical search against the 2024 T20 World Cup final. Requires internet access.
- Real fixture alerts require an open match. Demo alerts use background Web Push with VAPID keys. Voice questions need browser speech recognition.

## Deploy

See [deployment guide](DEPLOY.md) for the split Vercel and Oracle setup, optional two-hub Compose stack and bonus feature checks.

Build the Dockerfile on an always-on host with a persistent MySQL database. Supply PORT, database and LLM settings through host secrets. Use TLS, forward WebSocket upgrades on /ws, preserve the public host, disable idle suspension and run one simulator writer. Monitor /api/health and advancing demo sequences. Run the load test against the deployed address before submission. See [architecture](ARCHITECTURE.md) for limitations.

## Three-line description

Krikbuzz Live shows current and historical matches with batting, bowling and over graphs.<br>
Spring Boot and MySQL power match chat, predictions and rankings.<br>
The separate competition simulator provides WebSocket delivery replay and AI integration.
