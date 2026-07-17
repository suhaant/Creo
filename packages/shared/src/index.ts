/**
 * Shared pipeline contract for creo.
 * Every stage (transcribe → intent → research → script → edit → retention → publish)
 * reads and writes these types. The frontend renders them; the server produces them.
 */

// ─── Pipeline stages (mirror the 7 screens + the bottom step indicator) ───
export const STAGES = [
  'voice', // 1. voice prompt / home
  'intent', // 2. intent review
  'script', // 3. script loop
  'record', // 4. teleprompter recording
  'edit', // 5. edit loop
  'retention', // 6. retention prediction (hero)
  'publish', // 7. publish preview (mocked)
] as const;
export type Stage = (typeof STAGES)[number];

export const NICHE = 'tech' as const;
export type Niche = typeof NICHE;

// ─── 1–2. Voice → structured brief ────────────────────────────────────
export type Tone = 'energetic' | 'deadpan' | 'educational' | 'story' | 'hype';

export interface Transcript {
  text: string;
  /** transcription confidence 0..1, if the provider reports it */
  confidence?: number;
  source: 'deepgram' | 'whisper' | 'mock';
}

export interface Brief {
  idea: string;
  tone: Tone;
  targetLengthSec: number;
  /** user-stated details the script loop must cover */
  mustInclude: string[];
  niche: Niche;
}

// ─── 3. Reference research (single-shot, not a loop) ──────────────────
export interface ReferenceReel {
  id: string;
  url: string;
  caption: string;
  transcript?: string;
  likes?: number;
  views?: number;
  durationSec?: number;
  /** which layer produced this record — for honest "fixture vs live" demo narration */
  source: 'zero' | 'fixture';
}

export interface ReferencePatterns {
  hookStyle: string;
  pacing: string;
  structure: string;
  cta: string;
  /** short bullet notes the script loop can consume directly */
  notes: string[];
}

// ─── 3. Script loop ───────────────────────────────────────────────────
export interface ScriptSection {
  role: 'hook' | 'body' | 'cta';
  text: string;
  /** estimated on-screen seconds for teleprompter pacing */
  estSec: number;
}

export interface ScriptDraft {
  sections: ScriptSection[];
  /** full flattened script for the teleprompter */
  fullText: string;
  wordCount: number;
  estDurationSec: number;
}

/** Each criterion scored 0..100; `pass` gate is per-run threshold. */
export interface RubricScore {
  hookStrength: number; // payload in first 3s
  pacing: number; // vs reference set
  lengthMatch: number; // vs target length
  detailCoverage: number; // covers user-stated must-includes
  overall: number; // weighted mean
  notes: string; // one-line critique used to drive the next revision
}

export interface ScriptIteration {
  iteration: number; // 0-indexed
  draft: ScriptDraft;
  score: RubricScore;
  passed: boolean;
}

export interface ScriptLoopResult {
  iterations: ScriptIteration[];
  final: ScriptDraft;
  passThreshold: number;
}

// ─── 5. Edit loop ─────────────────────────────────────────────────────
export type EditStep = 'captions' | 'silence' | 'music' | 'cards';

export interface EditCheck {
  step: EditStep;
  passed: boolean;
  /** measured value that drove the pass/fail (e.g. residual silence seconds) */
  measured?: number;
  target?: number;
  detail: string;
}

export interface EditLoopResult {
  attempts: number;
  checks: EditCheck[];
  outputPath: string; // server-relative path to the edited video
  durationSec: number;
}

// ─── 6. Retention loop (hero) ─────────────────────────────────────────
export interface RetentionPoint {
  t: number; // seconds
  retention: number; // 0..1 predicted fraction still watching
}

export interface RetentionFlag {
  t: number;
  reason: string; // e.g. "dead air 0:07–0:09"
  severity: 'low' | 'med' | 'high';
  /** targeted fix handed back to the edit loop */
  fix: string;
}

/** The structural signals the predictor weighs (PRD §6). */
export interface RetentionSignals {
  hookPayloadSec: number; // when the payload lands
  avgShotLenSec: number; // cut pace
  deadAirSec: number; // total silence gaps
  wordsPerSec: number; // density
  totalLenSec: number;
  nicheBenchmarkSec: number;
}

export interface RetentionPrediction {
  curve: RetentionPoint[];
  flags: RetentionFlag[];
  signals: RetentionSignals;
  /** predicted average view-through 0..1, comparable to IG's aggregate watch-time */
  predictedAvgViewThrough: number;
  score: number; // 0..100; below threshold → feed fixes to edit loop
  passThreshold: number;
}

/** Post-publish validation half — mocked in v1 (PRD §6 demo note). */
export interface RetentionValidation {
  predictedAvgViewThrough: number;
  actualAvgViewThrough: number; // from IG Graph API (mocked)
  error: number;
  /** signal-weight adjustments carried into the next video */
  recalibration: Record<string, number>;
  mocked: true;
}

// ─── 7. Publish (mocked, gated) ───────────────────────────────────────
export interface PublishState {
  ready: boolean;
  gated: boolean; // passed the Pomerium access-control layer
  mocked: true;
  caption: string;
  /** how the gate resolved — 'pomerium' (verified) or 'mock' (unconfigured) */
  gate?: { mode: 'pomerium' | 'mock'; identity: string | null };
}

// ─── Job: the whole run threaded through one object ───────────────────
export type JobStatus = 'idle' | 'running' | 'done' | 'error';

export interface Job {
  id: string;
  stage: Stage;
  status: JobStatus;
  transcript?: Transcript;
  brief?: Brief;
  references?: ReferenceReel[];
  patterns?: ReferencePatterns;
  script?: ScriptLoopResult;
  edit?: EditLoopResult;
  retention?: RetentionPrediction;
  validation?: RetentionValidation;
  publish?: PublishState;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export const DEFAULTS = {
  targetLengthSec: 30,
  scriptPassThreshold: 80,
  scriptMaxIterations: 2,
  retentionPassThreshold: 65,
  editMaxAttempts: 2,
  referenceReelCount: 2,
  nicheBenchmarkSec: 34, // tech-niche norm; tune before demo
} as const;
