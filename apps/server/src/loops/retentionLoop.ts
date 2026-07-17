import type {
  EditLoopResult,
  RetentionFlag,
  RetentionPoint,
  RetentionPrediction,
  RetentionSignals,
  RetentionValidation,
  ScriptLoopResult,
} from '@creo/shared';
import { DEFAULTS } from '@creo/shared';

interface RetentionInput {
  script: ScriptLoopResult;
  edit: EditLoopResult;
  targetLengthSec: number;
  /** persisted signal weights from prior videos (the cross-video half) */
  weights?: Partial<Record<keyof RetentionSignals, number>>;
}

/** Derive structural signals (PRD §6) from the script + edit outputs. */
function deriveSignals(input: RetentionInput): RetentionSignals {
  const { script, edit, targetLengthSec } = input;
  const hook = script.final.sections.find((s) => s.role === 'hook');
  const silenceCheck = edit.checks.find((c) => c.step === 'silence');
  const words = script.final.wordCount;
  const len = edit.durationSec || script.final.estDurationSec || targetLengthSec;

  return {
    hookPayloadSec: hook ? Math.min(hook.estSec, 5) : 4,
    avgShotLenSec: len / Math.max(1, script.final.sections.length),
    deadAirSec: silenceCheck?.measured ?? 0.3,
    wordsPerSec: words / Math.max(1, len),
    totalLenSec: len,
    nicheBenchmarkSec: DEFAULTS.nicheBenchmarkSec,
  };
}

/**
 * Predict a second-by-second retention curve. Deterministic model (reliable on
 * stage): starts at 1.0, applies a hook-timing skip penalty, steady density/pace
 * decay, localized dips at dead-air, and an overrun penalty past the niche norm.
 */
function predictCurve(s: RetentionSignals, deadAirAt: number): {
  curve: RetentionPoint[];
  flags: RetentionFlag[];
} {
  const flags: RetentionFlag[] = [];
  const total = Math.max(5, Math.round(s.totalLenSec));
  const curve: RetentionPoint[] = [];

  // hook skip-rate: payload after 3s costs early viewers (IG's top signal)
  const hookPenalty = Math.max(0, s.hookPayloadSec - 3) * 0.06;
  if (s.hookPayloadSec > 3) {
    flags.push({
      t: 1,
      reason: `Hook payload lands at ${s.hookPayloadSec.toFixed(1)}s — past the 3s skip window`,
      severity: s.hookPayloadSec > 4 ? 'high' : 'med',
      fix: 'Move the reveal into the first sentence; cut the wind-up',
    });
  }

  // per-second baseline decay from density + slow cut pace
  const densityDecay = 0.008 + Math.max(0, s.wordsPerSec - 3) * 0.004;
  const paceDecay = Math.max(0, s.avgShotLenSec - 6) * 0.002;

  let r = 1 - hookPenalty;
  for (let t = 0; t <= total; t++) {
    if (t <= 2) r -= hookPenalty / 2; // front-load the hook loss
    r -= densityDecay + paceDecay;

    // localized dip at the dead-air gap
    if (Math.abs(t - deadAirAt) < 1 && s.deadAirSec > 0.5) r -= 0.05;

    // overrun penalty past niche benchmark
    if (t > s.nicheBenchmarkSec) r -= 0.012;

    curve.push({ t, retention: clamp(r) });
  }

  if (s.deadAirSec > 0.5) {
    flags.push({
      t: deadAirAt,
      reason: `Dead air ~${fmt(deadAirAt)} (${s.deadAirSec.toFixed(1)}s) predicts a drop`,
      severity: 'med',
      fix: `Tighten the transition at ${fmt(deadAirAt)}`,
    });
  }
  if (s.totalLenSec > s.nicheBenchmarkSec + 5) {
    flags.push({
      t: Math.round(s.nicheBenchmarkSec),
      reason: `Runs ${Math.round(s.totalLenSec - s.nicheBenchmarkSec)}s over the tech-niche norm (${s.nicheBenchmarkSec}s)`,
      severity: 'low',
      fix: 'Trim the body or drop the second example',
    });
  }
  return { curve, flags };
}

export function runRetentionLoop(input: RetentionInput): RetentionPrediction {
  const signals = deriveSignals(input);
  // place the dead-air dip at the hook→body transition (~0:07 in the demo)
  const deadAirAt = Math.max(2, Math.round(signals.hookPayloadSec) + 4);
  const { curve, flags } = predictCurve(signals, deadAirAt);

  const predictedAvgViewThrough =
    curve.reduce((a, p) => a + p.retention, 0) / Math.max(1, curve.length);
  const score = Math.round(predictedAvgViewThrough * 100);

  return {
    curve,
    flags,
    signals,
    predictedAvgViewThrough: round3(predictedAvgViewThrough),
    score,
    passThreshold: DEFAULTS.retentionPassThreshold,
  };
}

/**
 * Post-publish validation (PRD §6) — MOCKED in v1. Pulls "real" aggregate
 * watch-time (simulated), compares to the prediction, and returns signal-weight
 * nudges to carry into the next video. Never claimed as live.
 */
export function validateAgainstWatchTime(prediction: RetentionPrediction): RetentionValidation {
  // simulate IG Graph API aggregate watch-time near the prediction, with drift
  const actual = clamp(prediction.predictedAvgViewThrough + (Math.random() * 0.16 - 0.08));
  const error = round3(actual - prediction.predictedAvgViewThrough);
  // nudge the weight of whatever signal we over/under-weighted
  const recalibration: Record<string, number> = {
    hookPayloadSec: round3(-error * 0.5),
    wordsPerSec: round3(-error * 0.3),
  };
  return {
    predictedAvgViewThrough: prediction.predictedAvgViewThrough,
    actualAvgViewThrough: round3(actual),
    error,
    recalibration,
    mocked: true,
  };
}

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const round3 = (n: number) => Math.round(n * 1000) / 1000;
const fmt = (t: number) => `0:${String(Math.round(t)).padStart(2, '0')}`;
