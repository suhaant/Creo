import { Router } from 'express';
import multer from 'multer';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createJob, getJob, patchJob } from './store.js';
import { transcribe } from './services/transcribe.js';
import { extractBrief, extractPatterns } from './services/brief.js';
import { scrapeReferenceReels } from './services/scrape.js';
import { normalizeReels } from './services/normalize.js';
import { runScriptLoop } from './loops/scriptLoop.js';
import { runEditLoop } from './loops/editLoop.js';
import { runRetentionLoop, validateAgainstWatchTime } from './loops/retentionLoop.js';
import { gatePublish } from './services/pomerium.js';
import type { Brief } from '@creo/shared';

const STORAGE = resolve(process.cwd(), 'storage');
mkdirSync(STORAGE, { recursive: true });
const upload = multer({ dest: STORAGE });

export const router = Router();

const found = (res: any, id: string) => {
  const job = getJob(id);
  if (!job) res.status(404).json({ error: 'job not found' });
  return job;
};

// create a run
router.post('/jobs', (_req, res) => res.json(createJob()));
router.get('/jobs/:id', (req, res) => {
  const job = found(res, req.params.id);
  if (job) res.json(job);
});

// 1–2. voice → transcript → brief
router.post('/jobs/:id/transcribe', upload.single('audio'), async (req, res) => {
  const job = found(res, req.params.id);
  if (!job) return;
  const transcript = await transcribe(req.file ? readFile(req.file.path) : undefined, req.file?.mimetype);
  const brief = await extractBrief(transcript);
  res.json(patchJob(job.id, { stage: 'intent', status: 'done', transcript, brief }));
});

// 2→3. accept (possibly edited) brief, run reference research + pattern extraction
router.post('/jobs/:id/research', async (req, res) => {
  const job = found(res, req.params.id);
  if (!job) return;
  const brief = (req.body?.brief as Brief) ?? job.brief;
  if (!brief) return res.status(400).json({ error: 'no brief' });

  const scraped = await scrapeReferenceReels();
  const normalized = await normalizeReels(scraped.reels);
  const patterns = await extractPatterns(normalized.reels);
  res.json(
    patchJob(job.id, {
      stage: 'script',
      status: 'done',
      brief,
      references: normalized.reels,
      patterns,
    }),
  );
});

// 3. script loop
router.post('/jobs/:id/script', async (req, res) => {
  const job = found(res, req.params.id);
  if (!job) return;
  if (!job.brief || !job.patterns) return res.status(400).json({ error: 'run research first' });
  const script = await runScriptLoop(job.brief, job.patterns);
  res.json(patchJob(job.id, { stage: 'record', status: 'done', script }));
});

// 4. store the recording
router.post('/jobs/:id/record', upload.single('video'), (req, res) => {
  const job = found(res, req.params.id);
  if (!job) return;
  res.json(patchJob(job.id, { stage: 'edit', status: 'done' }));
  // path retained on disk at req.file?.path for the edit loop
  (job as any)._videoPath = req.file?.path;
});

// 5. edit loop
router.post('/jobs/:id/edit', async (req, res) => {
  const job = found(res, req.params.id);
  if (!job) return;
  if (!job.brief) return res.status(400).json({ error: 'no brief' });
  const edit = await runEditLoop({
    brief: job.brief,
    videoPath: (job as any)._videoPath,
    retentionFixes: req.body?.fixes,
  });
  res.json(patchJob(job.id, { stage: 'retention', status: 'done', edit }));
});

// 6. retention prediction (hero)
router.post('/jobs/:id/retention', async (req, res) => {
  const job = found(res, req.params.id);
  if (!job) return;
  if (!job.script || !job.edit || !job.brief)
    return res.status(400).json({ error: 'run script + edit first' });
  const retention = runRetentionLoop({
    script: job.script,
    edit: job.edit,
    targetLengthSec: job.brief.targetLengthSec,
  });
  res.json(patchJob(job.id, { stage: 'retention', status: 'done', retention }));
});

// 6b. apply retention fixes → re-run edit loop → re-predict
router.post('/jobs/:id/apply-fixes', async (req, res) => {
  const job = found(res, req.params.id);
  if (!job || !job.brief || !job.script || !job.retention) {
    return res.status(400).json({ error: 'nothing to fix' });
  }
  const fixes = job.retention.flags.map((f) => f.fix);
  const edit = await runEditLoop({ brief: job.brief, videoPath: (job as any)._videoPath, retentionFixes: fixes });
  const retention = runRetentionLoop({ script: job.script, edit, targetLengthSec: job.brief.targetLengthSec });
  res.json(patchJob(job.id, { stage: 'retention', status: 'done', edit, retention }));
});

// 7. publish (mocked) — gated by Pomerium access control — + validation (mocked)
router.post('/jobs/:id/publish', async (req, res) => {
  const job = found(res, req.params.id);
  if (!job || !job.retention || !job.brief) return res.status(400).json({ error: 'not ready' });

  // Pomerium gate in front of the one external action.
  const gate = await gatePublish(req.headers);
  if (!gate.allowed) {
    return res.status(403).json({ error: 'blocked by access control', reason: gate.reason });
  }

  const validation = validateAgainstWatchTime(job.retention);
  res.json(
    patchJob(job.id, {
      stage: 'publish',
      status: 'done',
      validation,
      publish: {
        ready: true,
        gated: gate.gated,
        mocked: true,
        caption: `${job.brief.idea} #tech #coding #devlife`,
        gate: { mode: gate.mode, identity: gate.identity },
      },
    }),
  );
});

function readFile(p: string): Buffer {
  return readFileSync(p);
}
