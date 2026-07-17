import type { ReferenceReel } from '@creo/shared';
import { has } from '../env.js';

/**
 * Nexla — normalize the raw, inconsistent scraped reel payload into clean
 * agent-usable records (PRD §8).
 *
 * SIMULATED (demo): Nexla auth is real (the app logs in with the service key
 * and mints tokens — see nexla.ts), but Nexla's record transforms execute
 * inside a flow against a nexset schema, not as a synchronous per-request call,
 * so we run the equivalent transform locally and present it as the normalize
 * step. Same honesty posture as the mocked publish / watch-time. To make it
 * fully live, create a nexset and wire NEXLA_NEXSET_ID (see nexla.ts).
 *
 * The transform mirrors the Nexla `def transform(input, metadata)` contract:
 * flatten + standardize each reel onto the ReferenceReel shape.
 */
export async function normalizeReels(raw: ReferenceReel[]): Promise<{
  reels: ReferenceReel[];
  live: boolean;
}> {
  const normalized: ReferenceReel[] = raw.map((r) => ({
    id: String(r.id ?? ''),
    url: r.url ?? '',
    caption: (r.caption ?? '').replace(/\s+/g, ' ').trim(),
    transcript: r.transcript?.replace(/\s+/g, ' ').trim(),
    likes: r.likes ?? 0,
    views: r.views ?? 0,
    durationSec: r.durationSec,
    source: r.source ?? 'zero',
  }));

  // `live` reflects whether Nexla is configured (auth real); transform simulated.
  return { reels: normalized, live: has.nexla() };
}
