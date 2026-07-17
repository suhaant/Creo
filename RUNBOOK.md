# creo — Setup Runbook

Exact steps to get creo running, from "mocked flow" to "real end-to-end." Follow top to bottom. Everything is optional past Step 2 — the app runs fully on mocks with zero keys.

Platform notes assume **Windows 11 + PowerShell** (your setup). Bash equivalents are noted where they differ.

---

## Prerequisites

- **Node.js ≥ 20** — check with `node -v`. If missing: `winget install OpenJS.NodeJS.LTS`
- A terminal open in the project root: `cd C:\Users\suhaa\Downloads\HUM\creo`

---

## Step 0 — Run it (mocked, works immediately)

```powershell
npm install
Copy-Item .env.example .env    # bash: cp .env.example .env
npm run dev
```

This starts **two** servers via one command:
- API server → http://localhost:8787
- Web app → http://localhost:5173

Open **http://localhost:5173**. The full 7-screen flow works, but with canned data (fixed example idea, deterministic scores). To stop: `Ctrl+C`.

**Sanity check:** open http://localhost:8787/api/health — you should see `{"ok":true, ...}` with every capability `false` (all mocked). That's expected at this stage.

---

## Step 1 — Record in a REAL browser

The recording screens need mic + camera. Open **http://localhost:5173 in Chrome or Edge on your own machine** (not any embedded/preview browser) and **Allow** when prompted for mic and camera. `localhost` counts as a secure context, so this works with no certs or extra setup.

If you deny or have no devices, the app falls back to the example idea and keeps going — it won't dead-end.

---

## Step 2 — Turn on real capabilities

Edit `.env` and fill in the keys you want. Each line independently upgrades one stage from mock → live. **Restart `npm run dev` after any `.env` change.**

### 2a. Real transcription (speak your actual idea) — REQUIRED for a real demo

Pick one:

```ini
# Option A — Deepgram (simplest, free credits at console.deepgram.com)
DEEPGRAM_API_KEY=your_key_here

# Option B — OpenAI Whisper (platform.openai.com)
OPENAI_API_KEY=your_key_here
```

### 2b. Real Claude reasoning (brief + script loop + retention) — REQUIRED for a real demo

```ini
ANTHROPIC_API_KEY=your_key_here
# ANTHROPIC_MODEL defaults to claude-sonnet-5 — leave as is unless you want another
```

Get a key at console.anthropic.com. This makes the script loop genuinely revise and the retention predictor reason over the real video structure (instead of the deterministic mock).

### 2c. Real video editing (ffmpeg) — REQUIRED for the real edit loop

Install ffmpeg and make sure it's on PATH:

```powershell
winget install Gyan.FFmpeg
```

**Close and reopen your terminal** (so PATH refreshes), then verify:

```powershell
ffmpeg -version
```

No env var needed — the edit loop auto-detects ffmpeg. Without it, the edit loop *simulates* (still shows the "caught a flaw → re-ran" beat, just not on real footage).

### 2d. Sponsor integrations (all three required for judging)

**Zero.xyz — reference-reel scraping ✅ working**

```powershell
npm install -g @zeroxyz/cli   # one-time
zero auth login               # device-code sign-in (grants $5 credit first time)
zero wallet fund              # top up if the balance runs low
```

Nothing else needed — the app pins a verified x402 capability and scrapes real reels (~$0.014/run). Optional in `.env`: `ZERO_IG_HANDLE` (default `mkbhd`), `ZERO_MAX_PAY`.

**Nexla — normalize scraped data** (needs an express.dev service key)

```powershell
npm install -g @nexla/nexla-cli        # one-time (already installed on this machine)
# get a service key at https://www.express.dev/, then:
$token = nexla-cli login --service-key <your-service-key>
```

Put in `.env`:
```ini
NEXLA_API_URL=https://dev-api-express-code.nexla.com/
NEXLA_TOKEN=<the token printed above>
```
⚠️ The normalize transform in `services/normalize.ts` assumes a `def transform(record)` Python contract — run one `nexla-cli transforms test` once you have the token to confirm, and I'll adjust if Nexla expects a different entrypoint.

**Pomerium — publish access gate** (runs as a local proxy in front of creo)

The `pomerium/` folder has a ready `docker-compose.yaml` + `config.yaml` (secrets pre-generated). One-time IdP setup:

1. Create a Google OAuth client at https://console.cloud.google.com/apis/credentials
   → Authorized redirect URI: `https://authenticate.localhost.pomerium.io/oauth2/callback`
2. Paste the client id/secret into `pomerium/config.yaml` (`idp_client_id`, `idp_client_secret`).
3. Start Docker Desktop, then:

```powershell
npm run dev                    # creo on the host, as usual
cd pomerium; docker compose up # Pomerium proxy on :8443
```

4. In `.env` set `POMERIUM_ENFORCE=1` and restart creo.
5. Open **https://creo.localhost.pomerium.io:8443** — Pomerium makes you log in, then the app loads and `publish` succeeds with your real identity. Hitting `/api/*/publish` directly (bypassing the proxy) now returns 403.

⚠️ This is the one piece I couldn't test end-to-end here (Docker daemon was stopped, no OAuth app yet). The app side is done; ping me when you start Docker + have the OAuth client and we'll shake out any config quirks together.

### After editing `.env`

Restart the dev server, then re-check **http://localhost:8787/api/health** — each capability you configured should now read `true`.

---

## Step 3 — Two integrations that need a schema check before going live

A key alone isn't enough for these; the response shapes must be confirmed against the real service.

- **Zero** — after `zero auth login`, run once:
  ```powershell
  zero search "instagram reels scraper"
  zero get <token-from-results>
  ```
  Compare the capability's request body + response fields to `buildBody` / `mapReel` in `apps/server/src/services/scrape.ts` and adjust if they differ. If they don't match, it just falls back to the cached fixture — no crash.

- **Nexla** — confirm the endpoint/auth in `apps/server/src/services/normalize.ts` (currently `POST https://dataops.nexla.io/flows/:id/run`) against your Nexla docs / agent CLI, and the output record shape.

---

## Step 4 — Demo-safety switch

To force every external call to its cached fixture (no network, no paid APIs — identical flow):

```ini
USE_FIXTURES=1
```

Use this for rehearsals or bad venue wifi. Set back to `0` for the real run.

---

## Minimum for a convincing live demo

1. `DEEPGRAM_API_KEY` (or `OPENAI_API_KEY`)
2. `ANTHROPIC_API_KEY`
3. ffmpeg installed
4. Open in Chrome/Edge, allow mic + camera

That gets you: speak a real idea → real transcript → script loop that genuinely revises → real edit → live retention prediction → gated (mocked) publish. The three sponsors layer on top with fallbacks, so they can't break the run.

---

## Common issues

| Symptom | Fix |
|---|---|
| `/api/health` returns 500 or the web app can't reach the API | API server didn't start on 8787. Check the `[server]` lines in the `npm run dev` output; make sure nothing else uses 8787 (`SERVER_PORT` in `.env` to change). |
| Recording button does nothing / spins | Opened in a browser that can't grant mic/camera. Use Chrome/Edge on localhost and Allow the permission prompts. |
| Script scores don't change across passes | Running on the mock (no `ANTHROPIC_API_KEY`). The mock still climbs 68→81 by design; add the key for real scoring. |
| ffmpeg "not found" | Reopen the terminal after `winget install` so PATH refreshes; confirm with `ffmpeg -version`. |
| Your spoken words are ignored (always the same example idea) | No transcription key set — add `DEEPGRAM_API_KEY` or `OPENAI_API_KEY`. |
| Port 5173 already in use | Another dev server is running. Stop it, or Vite will pick the next free port (watch the `[web]` output for the actual URL). |

---

## Useful commands

```powershell
npm run dev          # run server + web together (dev)
npm run dev:server   # just the API
npm run dev:web      # just the web app
npm run typecheck    # type-check all three workspaces
npm run build        # production build of all workspaces
```
