import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { env, has } from '../env.js';

/**
 * Thin wrapper over the `nexla-cli` (Nexla) — enterprise data-integration.
 *
 * IMPORTANT (verified against the live API): `nexla-cli transforms test` is a
 * validation/dry-run that only returns real `output` when given a real nexset
 * context (`--parent-nexset-id`). Nexla's record transforms execute inside a
 * flow (source → nexset → transform → sink), not as a synchronous per-record
 * call. So this module can invoke a transform correctly, but a standalone
 * `transforms test` returns an empty `output` and the caller falls back to
 * local normalization. Wire `parentNexsetId` once a nexset exists to go live.
 *
 * Auth: NEXLA_SERVICE_KEY (permanent) → the app mints a token via `login`.
 * Contract (Nexla docs): `def transform(input, metadata): ... return output`.
 * We spawn `node <nexla.js>` directly (no shell) so JSON args pass verbatim —
 * spawning the .cmd via a Windows shell strips the quotes and corrupts --input.
 */

interface Resolved {
  exec: string; // executable to spawn
  prefix: string[]; // leading args (the JS entry when spawning via node)
  useShell: boolean; // true only for the .cmd fallback
  concrete: boolean;
}
let resolved: Resolved | undefined;

function resolveNexla(): Resolved {
  if (resolved) return resolved;
  const appdata = process.env.APPDATA;
  // Prefer the JS entry so we can spawn without a shell (clean arg passing).
  const jsCandidates = [
    appdata ? join(appdata, 'npm', 'node_modules', '@nexla', 'nexla-cli', 'bin', 'nexla.js') : undefined,
    '/usr/local/lib/node_modules/@nexla/nexla-cli/bin/nexla.js',
    join(homedir(), '.npm-global', 'lib', 'node_modules', '@nexla', 'nexla-cli', 'bin', 'nexla.js'),
  ].filter(Boolean) as string[];
  const js = jsCandidates.find((c) => existsSync(c));
  if (js) {
    resolved = { exec: process.execPath, prefix: [js], useShell: false, concrete: true };
    return resolved;
  }
  // Fallback: the .cmd/bin on PATH (needs a shell → JSON args may be fragile).
  const cmd = [process.env.NEXLA_CLI, appdata ? join(appdata, 'npm', 'nexla-cli.cmd') : undefined]
    .filter(Boolean)
    .find((c) => existsSync(c as string)) as string | undefined;
  resolved = { exec: cmd ?? 'nexla-cli', prefix: [], useShell: !cmd || cmd.endsWith('.cmd'), concrete: !!cmd };
  return resolved;
}

function q(s: string): string {
  return /[\s&()[\]{}^=;!'+,`~<>|"]/.test(s) ? `"${s.replace(/"/g, '\\"')}"` : s;
}

/** Spawn nexla-cli. Injects NEXLA_API_URL (+ optional token). */
function runCli(args: string[], token?: string, timeoutMs = 60_000): Promise<{ code: number; out: string }> {
  const { exec, prefix, useShell } = resolveNexla();
  const full = [...prefix, ...args];
  const childEnv: NodeJS.ProcessEnv = { ...process.env, NEXLA_API_URL: env.nexlaApiUrl };
  if (token) childEnv.NEXLA_TOKEN = token;

  return new Promise((resolve) => {
    const p = useShell
      ? spawn([q(exec), ...full.map(q)].join(' '), { shell: true, env: childEnv })
      : spawn(exec, full, { shell: false, env: childEnv });
    let out = '';
    let err = '';
    const timer = setTimeout(() => p.kill(), timeoutMs);
    p.stdout?.on('data', (d: Buffer) => (out += d));
    p.stderr?.on('data', (d: Buffer) => (err += d));
    p.on('error', () => {
      clearTimeout(timer);
      resolve({ code: 1, out: '' });
    });
    p.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0 && err) console.warn('[nexla]', args[0], err.split('\n')[0]);
      resolve({ code: code ?? 1, out: out.trim() });
    });
  });
}

// cache the minted token; access tokens live ~1h, so refresh well before that
let tokenCache: { token: string; expires: number } | undefined;

async function resolveToken(): Promise<string | null> {
  if (env.nexlaToken) return env.nexlaToken;
  if (!env.nexlaServiceKey) return null;
  if (tokenCache && Date.now() < tokenCache.expires) return tokenCache.token;
  const { code, out } = await runCli(['login', '--service-key', env.nexlaServiceKey]);
  if (code !== 0 || !out) return null;
  tokenCache = { token: out, expires: Date.now() + 50 * 60_000 };
  return out;
}

/**
 * Run a Nexla record transform over `records`. Returns the transformed rows,
 * or null if Nexla produced nothing (→ caller falls back to local). Pass
 * `parentNexsetId` to run against a real nexset (required for live output).
 */
export async function runTransform<T = unknown>(
  code: string,
  records: unknown[],
  parentNexsetId?: string,
): Promise<T[] | null> {
  const token = await resolveToken();
  if (!token) return null;

  const args = [
    'transforms', 'test',
    '--language', 'python',
    '--code', code,
    '--input', JSON.stringify(records),
    '-o', 'json',
  ];
  if (parentNexsetId) args.push('--parent-nexset-id', parentNexsetId);

  const { code: exit, out } = await runCli(args, token, 90_000);
  if (exit !== 0 || !out) return null;
  try {
    const parsed = JSON.parse(out) as { output?: T[]; errors?: unknown[] };
    return parsed.output && parsed.output.length > 0 ? parsed.output : null;
  } catch {
    return null;
  }
}

export const nexla = {
  available: () => resolveNexla().concrete && has.nexla(),
};
