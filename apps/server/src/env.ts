import dotenv from 'dotenv';
import { resolve } from 'node:path';

// load repo-root .env first, then a server-local one if present
dotenv.config({ path: resolve(process.cwd(), '../../.env') });
dotenv.config();

const get = (k: string, fallback = '') => process.env[k]?.trim() || fallback;

export const env = {
  // dedicated var so external tooling that injects PORT (e.g. preview harnesses)
  // can't collide the API with the web dev server. Vite proxies /api → this port.
  port: Number(get('SERVER_PORT', '8787')),
  useFixtures: get('USE_FIXTURES') === '1',

  anthropicKey: get('ANTHROPIC_API_KEY'),
  anthropicModel: get('ANTHROPIC_MODEL', 'claude-sonnet-5'),

  deepgramKey: get('DEEPGRAM_API_KEY'),
  openaiKey: get('OPENAI_API_KEY'),

  // Zero.xyz — capability discovery + payment for scraping the reference reels.
  // Auth/funding live in the `zero` CLI itself; these only tune the run.
  zeroIgHandle: get('ZERO_IG_HANDLE', 'mkbhd'), // stable tech creator to pull reels from
  zeroMaxPay: Number(get('ZERO_MAX_PAY', '0.5')),

  // Nexla — normalize scraped reels via `nexla-cli transforms test`.
  // Prefer NEXLA_SERVICE_KEY (permanent; the app mints + refreshes short-lived
  // tokens from it). NEXLA_TOKEN is an escape hatch for a pre-minted token.
  // Service key: Nexla UI → Settings → Authentication → Create Service Key.
  nexlaApiUrl: get('NEXLA_API_URL', 'https://dev-api-express-code.nexla.com/'),
  nexlaServiceKey: get('NEXLA_SERVICE_KEY'),
  nexlaToken: get('NEXLA_TOKEN'),
  // a nexset id gives `transforms test` a schema context so it emits real output
  nexlaNexsetId: get('NEXLA_NEXSET_ID') || undefined,

  // Pomerium — access-control gating in front of the (mocked) publish action.
  // Set POMERIUM_ENFORCE=1 once creo runs behind the Pomerium proxy (see /pomerium).
  pomeriumEnforce: get('POMERIUM_ENFORCE') === '1',
  pomeriumAudience: get('POMERIUM_AUDIENCE'),

  igGraphToken: get('IG_GRAPH_TOKEN'),
} as const;

/** True when a live provider is configured for a given capability. */
export const has = {
  anthropic: () => !env.useFixtures && !!env.anthropicKey,
  transcribe: () => !env.useFixtures && (!!env.deepgramKey || !!env.openaiKey),
  nexla: () => !env.useFixtures && (!!env.nexlaServiceKey || !!env.nexlaToken),
  pomerium: () => env.pomeriumEnforce,
};
