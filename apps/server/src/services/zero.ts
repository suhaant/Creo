import { spawn } from 'node:child_process';
import { existsSync, writeFileSync, unlinkSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * Thin wrapper over the `zero` CLI (Zero.xyz) — the capability search + payment
 * layer for agents. We use it to discover and call a paid Instagram-scraping
 * capability at runtime, following Zero's documented loop: search → get → fetch.
 *
 * The binary is authenticated + funded by the user (`zero auth login`, then
 * `zero wallet fund`). We never install it. Every method degrades to null on any
 * failure so the caller can fall back to fixtures — Zero's own anti-flake story.
 */

interface Resolved {
  bin: string; // command to spawn (always set; falls back to bare `zero`)
  concrete: boolean; // true when a real binary file was found on disk
}
let resolved: Resolved | undefined;

/** Resolve the zero binary once, per Zero's documented tiers + npm-global. */
function resolveZero(): Resolved {
  if (resolved) return resolved;
  const appdata = process.env.APPDATA; // Windows npm-global location
  const candidates = [
    process.env.ZERO_RUNNER,
    join(homedir(), '.zero', 'runtime', 'bin', 'zero'),
    join(homedir(), '.zero', 'runtime', 'bin', 'zero.cmd'),
    appdata ? join(appdata, 'npm', 'zero.cmd') : undefined, // npm i -g on Windows
    join(homedir(), '.npm-global', 'bin', 'zero'), // npm i -g on *nix
  ].filter(Boolean) as string[];
  const found = candidates.find((c) => existsSync(c));
  resolved = { bin: found ?? 'zero', concrete: !!found };
  return resolved;
}

/** Quote an arg for a Windows/POSIX shell command line (handles &, spaces, quotes). */
function q(s: string): string {
  return /[\s&()[\]{}^=;!'+,`~<>|"]/.test(s) ? `"${s.replace(/"/g, '\\"')}"` : s;
}

function runJson<T>(args: string[], timeoutMs = 60_000): Promise<T | null> {
  const { bin } = resolveZero();
  const cmd = [q(bin), ...args.map(q)].join(' ');
  return new Promise((resolve) => {
    const p = spawn(cmd, { shell: true });
    let out = '';
    let err = '';
    const timer = setTimeout(() => p.kill(), timeoutMs);
    p.stdout?.on('data', (d: Buffer) => (out += d));
    p.stderr?.on('data', (d: Buffer) => (err += d));
    p.on('error', () => {
      clearTimeout(timer);
      resolve(null);
    });
    p.on('close', () => {
      clearTimeout(timer);
      try {
        // some capabilities echo progress on stdout before the JSON — take the
        // last {...} or [...] block
        const match = out.match(/[\{\[][\s\S]*[\}\]]/);
        resolve(JSON.parse((match ? match[0] : out).trim()) as T);
      } catch {
        if (err) console.warn('[zero]', args[0], 'failed:', err.split('\n')[0]);
        resolve(null);
      }
    });
  });
}

export interface ZeroSearchResult {
  token: string; // z_xxx.N attribution token
  slug?: string;
  canonicalName?: string;
  url?: string;
  method?: string;
  availabilityStatus?: string;
}

export interface ZeroFetch<T = unknown> {
  runId?: string;
  ok: boolean;
  status?: number;
  body?: T;
}

export const zero = {
  /** A real Zero binary was found on disk (health hint; PATH calls still attempt). */
  available: () => resolveZero().concrete,

  /** Discover capabilities. Returns [] on any failure. */
  async search(query: string): Promise<ZeroSearchResult[]> {
    const res = await runJson<{ capabilities?: ZeroSearchResult[] } | ZeroSearchResult[]>([
      'search',
      query,
      '--json',
    ]);
    if (!res) return [];
    return Array.isArray(res) ? res : (res.capabilities ?? []);
  },

  /**
   * Call a capability. Zero pays the 402 automatically (x402/MPP), capped by
   * maxPay. GET → params must already be in `url`; POST → pass `body` (written
   * to a temp file to dodge shell-quoting of JSON). `capability` is a token,
   * slug, or uid.
   */
  async fetch<T = unknown>(
    url: string,
    capability: string,
    opts: { body?: unknown; maxPay?: number } = {},
  ): Promise<ZeroFetch<T> | null> {
    const args = ['fetch', url, '--capability', capability, '--max-pay', String(opts.maxPay ?? 0.5), '--json'];
    let tmp: string | undefined;
    if (opts.body !== undefined) {
      tmp = join(tmpdir(), `creo-zero-${Date.now()}.json`);
      writeFileSync(tmp, JSON.stringify(opts.body));
      args.push('-d', `@${tmp}`);
    }
    try {
      return await runJson<ZeroFetch<T>>(args, 120_000);
    } finally {
      if (tmp) try { unlinkSync(tmp); } catch { /* ignore */ }
    }
  },

  /** Leave a review so the run is attributed (best-effort, fire-and-forget). */
  review(runId: string, success: boolean, content: string): void {
    const { bin } = resolveZero();
    const cmd = [q(bin), 'review', runId, success ? '--success' : '--no-success', '--content', q(content)].join(' ');
    try {
      spawn(cmd, { shell: true, stdio: 'ignore' }).on('error', () => {});
    } catch {
      /* best effort */
    }
  },
};
