# Deployment

Keep the public frontend and API on separate HTTPS origins. Use the API origin for contract tests, including /ws. The Spring service also serves the full app at /#demo.

1. In Oracle Cloud, select an Always Free eligible VM and storage in your home region. Check the estimate before creation. Use Ubuntu with Docker Engine and Compose v2. Allow TCP 80 and 443 to Caddy. Keep MySQL, Redis and internal hub ports private. Point a DNS hostname you control at the VM.
2. Check out the private repository. Run npm ci on a trusted machine and generate a unique VAPID pair with `node -e "console.log(require('web-push').generateVAPIDKeys())"`. Store the values only on the host. Use a private .env beside compose.yaml with the following settings.

```dotenv
DB_PASSWORD=replace-with-long-random-password
FRONTEND_ORIGIN=https://your-project.vercel.app
API_HOST=api.your-domain.example
VAPID_PUBLIC=replace
VAPID_PRIVATE=replace
VAPID_SUBJECT=mailto:your-contact@example.org
LLM_URL=https://your-provider.example/v1/chat/completions
LLM_MODEL=your-model
LLM_TIMEOUT_SECONDS=4
LLM_KEY=your-server-only-key
```

3. Start `docker compose -f compose.yaml -f compose.scale.yaml up --build -d`. The app writes once to MySQL, a bridge publishes the ordered socket stream to Redis, two gateways subscribe and Caddy balances WebSockets. Use port 8182 locally without API_HOST. For production use only HTTPS. Back up the scores volume. Monitor disk usage, provider quotas and sequence advancement.
4. Import the repository into a personal Vercel Hobby project, framework Vite, output dist, with VITE_API_ORIGIN set to the HTTPS API origin without a trailing slash. Use the stable production URL for FRONTEND_ORIGIN and recreate the backend when changing it. Keep all server secrets out of Vercel's VITE_ variables.
5. Test with BASE set to the API origin in an isolated staging deployment. Run npm test and the Playwright suite. Visit the frontend on a phone, sign in, enable notifications, close the tab and verify a wicket. Allow microphone access for Voice. Load once online, reload offline, then reconnect and verify delivery order. The demo test checks offline reload on a packaged same-origin build.

Free compute is subject to capacity, quotas and possible reclamation. A paid LLM is optional. The 2.4-second simulator can generate 36,000 commentary calls per day. Use a provider hard spending cap or a preloaded local OpenAI-compatible model. Without a model the app uses deterministic fallback lines, question matching and basic moderation. No external API or hosting account is bundled.
