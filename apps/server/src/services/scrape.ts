import type { ReferenceReel } from '@creo/shared';
import { DEFAULTS } from '@creo/shared';
import { env } from '../env.js';
import { zero } from './zero.js';
import fixtures from '../fixtures/reels.json' with { type: 'json' };

/**
 * The capability we pin, discovered + verified via `zero get`/`zero fetch`:
 * "GEDX402 Social — Instagram Reels Feed" (SociaVault proxy). Synchronous GET,
 * x402 payment on Base, returns a handle's reels directly. We re-search each run
 * (fresh URL, per Zero guidance) but deterministically select this slug so the
 * response schema below stays valid; falls back to the fixture otherwise.
 */
const PINNED_SLUG = 'gedx402-social-instagram-reels-feed-24a2c779';
const CAP_URL = 'https://social.gedx402.com/v1/sociavault/instagram/reels';

/**
 * Stable source handle (PRD open question: stable, NOT trending). A fixed tech
 * creator keeps the reference set reproducible run-to-run. Override via env.
 */
export const SOURCE_HANDLE = env.zeroIgHandle || 'mkbhd';

/**
 * Pull tech reels via Zero.xyz — discover the pinned IG capability (search → get
 * → fetch), let Zero handle payment (x402), and return the raw-ish reels for
 * Nexla to normalize.
 *
 * Zero is also the anti-flake story (PRD §10): if discovery, the call, or auth
 * fails — or Zero isn't installed/funded — we fall back to the cached 2-reel
 * fixture and flag it (`source: 'fixture'`) so the demo narration stays honest.
 */
export async function scrapeReferenceReels(): Promise<{
  reels: ReferenceReel[];
  live: boolean;
}> {
  const fallback = () => ({ reels: fixtures as ReferenceReel[], live: false });

  if (env.useFixtures) return fallback();

  try {
    // Discover: prefer a fresh token/url for the pinned capability.
    const results = await zero.search('instagram reels feed by handle sociavault');
    const pick = results.find((r) => r.slug === PINNED_SLUG);
    const capability = pick?.token ?? PINNED_SLUG; // slug works as a direct ref too
    const url = `${pick?.url ?? CAP_URL}?handle=${encodeURIComponent(SOURCE_HANDLE)}&trim=true`;

    const res = await zero.fetch<any>(url, capability, { maxPay: env.zeroMaxPay });
    if (!res?.ok || !res.body) return fallback();

    const items = extractItems(res.body);
    if (items.length === 0) return fallback();

    if (res.runId) {
      zero.review(res.runId, true, `Pulled ${items.length} tech reels (@${SOURCE_HANDLE}) for creo reference research.`);
    }

    return {
      reels: items.slice(0, DEFAULTS.referenceReelCount).map(mapReel),
      live: true,
    };
  } catch (err) {
    console.warn('[scrape] Zero pull failed, using fixture:', (err as Error).message);
    return fallback();
  }
}

/** Dig the reel list out of the SociaVault proxy's nested envelope. */
function extractItems(body: any): any[] {
  const items = body?.data?.data?.items ?? body?.data?.items ?? body?.items;
  if (!items) return [];
  return Array.isArray(items) ? items : Object.values(items);
}

/** Map one raw IG reel record onto our ReferenceReel shape. */
function mapReel(it: any, i: number): ReferenceReel {
  const media = it.media ?? it;
  const code = media.code ?? it.code;
  return {
    id: String(media.pk ?? media.id ?? it.pk ?? `zero-${i}`),
    url: code ? `https://www.instagram.com/reel/${code}/` : '',
    caption: it.caption?.text ?? media.caption?.text ?? '',
    likes: it.like_count ?? media.like_count,
    views: it.play_count ?? it.ig_play_count ?? media.play_count,
    durationSec: it.video_duration ?? media.video_duration,
    source: 'zero',
  };
}
