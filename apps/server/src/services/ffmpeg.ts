import { spawn } from 'node:child_process';

/** Run an ffmpeg/ffprobe command; resolves with stdout+stderr. */
function run(bin: string, args: string[]): Promise<{ ok: boolean; out: string }> {
  return new Promise((resolve) => {
    const p = spawn(bin, args);
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('error', () => resolve({ ok: false, out }));
    p.on('close', (code) => resolve({ ok: code === 0, out }));
  });
}

let cached: boolean | null = null;
/** Is ffmpeg available on PATH? Cached after first probe. */
export async function ffmpegAvailable(): Promise<boolean> {
  if (cached !== null) return cached;
  const { ok } = await run('ffmpeg', ['-version']);
  cached = ok;
  return ok;
}

/** Video duration in seconds via ffprobe (0 if unavailable). */
export async function probeDuration(path: string): Promise<number> {
  const { ok, out } = await run('ffprobe', [
    '-v', 'error', '-show_entries', 'format=duration',
    '-of', 'default=noprint_wrappers=1:nokey=1', path,
  ]);
  const n = parseFloat(out.trim());
  return ok && Number.isFinite(n) ? n : 0;
}

/** Detect silent gaps (seconds of total dead air) via the silencedetect filter. */
export async function detectSilence(path: string, thresholdDb = -30, minSec = 0.6): Promise<number> {
  const { out } = await run('ffmpeg', [
    '-i', path, '-af', `silencedetect=noise=${thresholdDb}dB:d=${minSec}`, '-f', 'null', '-',
  ]);
  const durs = [...out.matchAll(/silence_duration:\s*([\d.]+)/g)].map((m) => parseFloat(m[1]));
  return durs.reduce((a, b) => a + b, 0);
}

/** Burn in captions + trim leading/trailing silence. Returns true on success. */
export async function applyEdit(input: string, output: string, srtPath?: string): Promise<boolean> {
  const filters = ['silenceremove=start_periods=1:start_threshold=-30dB'];
  if (srtPath) filters.push(`subtitles='${srtPath.replace(/'/g, "\\'")}'`);
  const { ok } = await run('ffmpeg', ['-y', '-i', input, '-vf', filters.join(','), output]);
  return ok;
}
