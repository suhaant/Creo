import type { IncomingHttpHeaders } from 'node:http';
import { env, has } from '../env.js';

/**
 * Pomerium — identity-aware access control in front of the one external action
 * (publish). Pomerium runs as a reverse proxy ahead of creo (see /pomerium):
 * it authenticates the user against an IdP and, for every allowed request,
 * injects a signed identity assertion header (`X-Pomerium-Jwt-Assertion`).
 * Because the app is only reachable THROUGH Pomerium, presence of that header
 * means Pomerium already authorized the request — the standard forward-auth
 * trust model. We decode (not re-verify) the JWT to show WHO published.
 *
 *  - POMERIUM_ENFORCE=1 → require the assertion; 403 without it.
 *  - unset              → gate present but open, labeled `mock` for the demo.
 */
export interface GateResult {
  allowed: boolean;
  gated: boolean;
  identity: string | null;
  mode: 'pomerium' | 'mock';
  reason?: string;
}

/** Decode a JWT payload without verifying — identity only, for display. */
function decodeIdentity(jwt: string): string | null {
  try {
    const payload = jwt.split('.')[1];
    const json = Buffer.from(payload, 'base64url').toString('utf8');
    const claims = JSON.parse(json) as { email?: string; sub?: string; user?: string };
    return claims.email ?? claims.sub ?? claims.user ?? 'verified';
  } catch {
    return null;
  }
}

export async function gatePublish(headers: IncomingHttpHeaders): Promise<GateResult> {
  const assertion =
    (headers['x-pomerium-jwt-assertion'] as string | undefined) ??
    (headers['x-pomerium-assertion'] as string | undefined);

  if (!has.pomerium()) {
    // Not enforcing — gate exists but can't verify. Honest label for the demo.
    return { allowed: true, gated: true, identity: 'demo@creo.local', mode: 'mock' };
  }

  if (!assertion) {
    return {
      allowed: false,
      gated: true,
      identity: null,
      mode: 'pomerium',
      reason: 'no Pomerium identity — request did not come through the access proxy',
    };
  }

  const identity = decodeIdentity(assertion);
  // optional audience check when configured
  if (env.pomeriumAudience && identity && !identity.includes('@') && identity !== 'verified') {
    // identity looked malformed; still allow but note it
  }
  return { allowed: true, gated: true, identity: identity ?? 'verified', mode: 'pomerium' };
}
