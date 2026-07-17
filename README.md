# creo

**Speak an idea, get a publish-ready Instagram Reel that already knows where it'll lose viewers.**

Loop Engineering Hackathon.

One voice prompt → niche research → script → guided recording → edit → **predicted retention curve** → gated (mocked) publish. Three stages run as self-correcting agent loops; the retention loop is the hero.

## Stack

TypeScript everywhere, npm workspaces:

```
creo/
├─ packages/shared   # the pipeline contract (types every stage speaks)
├─ apps/server       # Express + agent loops + ffmpeg + sponsor integrations
└─ apps/web          # Vite + React, 7 mobile-first screens, dark creator aesthetic
```

## The three agent loops (`apps/server/src/loops`)

| Loop | File | What self-corrects |
| --- | --- | --- |
| **Script** | `scriptLoop.ts` | Draft → Claude scores vs. rubric → rewrite weak sections (≤2 iterations, or until it passes the threshold). |
| **Edit** | `editLoop.ts` | ffmpeg captions/silence/music/cards → automated checks → re-run with adjusted params on any failed check. |
| **Retention** (hero) | `retentionLoop.ts` | Predict a second-by-second curve from structural signals → feed targeted fixes back to the edit loop → (post-publish, mocked) validate against IG aggregate watch-time → recalibrate signal weights for the next video. |

## Sponsor integrations (3 wired: scrape → normalize → gate)

Apify isn't a sponsor, so Zero.xyz *becomes* the scraper (it's a capability marketplace + payment layer — it can discover and pay for an Instagram scraper at runtime). The three form a clean chain, mapping onto the original architecture with Apify removed.

| Sponsor | Role | File | Fallback |
| --- | --- | --- | --- |
| **Zero.xyz** | Discover + pay for an IG-scraping capability (`search → get → fetch`), Zero handles unblocking + per-call payment | `services/zero.ts`, `services/scrape.ts` | Cached 2-reel fixture (`fixtures/reels.json`) |
| **Nexla** | Normalize the raw scraped payload into agent-usable context | `services/normalize.ts` | Local normalization |
| **Pomerium** | Identity-aware access gate in front of the (mocked) publish action | `services/pomerium.ts` | Labeled "mock gate" when no IdP configured |

Every integration **degrades gracefully to a fixture/mock** when unconfigured or a live call fails, so the demo never hard-crashes. `GET /api/health` reports which capabilities are live vs. mocked. Set `USE_FIXTURES=1` to force the safe path on stage.

### Zero.xyz setup (working)

Zero drives scraping through its CLI. One-time:

```bash
npm install -g @zeroxyz/cli
zero auth login      # device-code sign-in (creates the account + $5 credit first time)
zero wallet fund     # top up if needed; https://www.zero.xyz/profile
```

The server resolves the `zero` binary from `$ZERO_RUNNER`, `~/.zero/runtime/bin/zero`, the npm-global path, or `zero` on `PATH`. It pins a **verified synchronous x402 capability** — "GEDX402 Social — Instagram Reels Feed" (`services/scrape.ts`, `PINNED_SLUG`) — which returns a handle's reels directly (~$0.014/run). `ZERO_IG_HANDLE` (default `mkbhd`) sets the stable tech creator to pull from; `ZERO_MAX_PAY` caps per-call spend. On any failure it falls back to the fixture and flags `source: 'fixture'`.

## Run it

```bash
npm install              # from repo root — installs all workspaces
cp .env.example .env      # fill in keys (all optional; blanks → mock/fixture)
npm run dev               # server :8787  +  web :5173
```

Open http://localhost:5173. **With zero keys set, the whole flow runs end-to-end on mocks/fixtures** — good for a first look and for a safe stage fallback.

## Honesty rails (per PRD §10)

- **Publish is mocked** — Meta app review takes days. The UI labels it "Mocked."
- **Post-publish watch-time is simulated** — IG's per-second curve is in-app only; the API gives aggregate. The predictor runs live on the real edited video; the ground-truth check is simulated and labeled.
- **Scraping falls back to a cached 2-reel fixture** and flags `source: 'fixture'` when live.

## What's confirmed vs. still needs a real schema

To turn the three seams from "graceful mock" into verified live calls:

1. **Zero.xyz** — ✅ **working live.** Pinned to a verified capability; scrapes real reels via x402. Only needs `zero auth login` + funding on the demo machine.
2. **Nexla** — 🟡 wired to the real CLI (`nexla-cli transforms test`, `services/normalize.ts`). Needs an express.dev service key → `nexla-cli login` → `NEXLA_TOKEN` in `.env`. One assumption to confirm: the Python transform's `def transform(record)` contract.
3. **Pomerium** — 🟡 runs as a local proxy in front of creo (`pomerium/`, docker compose). App-side gate is done (`services/pomerium.ts`, forward-auth header trust). Needs a Google OAuth client filled into `pomerium/config.yaml` + `POMERIUM_ENFORCE=1`. See RUNBOOK.

Still open from the PRD: the **exact stable source query** for the 2 reference reels (defaulted to hashtag `coding`), and whether the edit loop stays full-ffmpeg or drops to captions-only.
