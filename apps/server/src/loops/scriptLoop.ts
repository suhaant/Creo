import type {
  Brief,
  ReferencePatterns,
  RubricScore,
  ScriptDraft,
  ScriptIteration,
  ScriptLoopResult,
} from '@creo/shared';
import { DEFAULTS } from '@creo/shared';
import { claudeJson } from '../services/claude.js';

const WPS = 2.6; // spoken words per second, for duration estimates

function toDraft(sections: ScriptDraft['sections']): ScriptDraft {
  const fullText = sections.map((s) => s.text).join(' ');
  const wordCount = fullText.split(/\s+/).filter(Boolean).length;
  return { sections, fullText, wordCount, estDurationSec: Math.round(wordCount / WPS) };
}

async function draftScript(
  brief: Brief,
  patterns: ReferencePatterns,
  critique?: string,
): Promise<ScriptDraft> {
  const { data } = await claudeJson<{ sections: ScriptDraft['sections'] }>({
    system:
      'You write short-form tech reel scripts. Output sections: an array of ' +
      '{ role: "hook"|"body"|"cta", text, estSec }. The hook must deliver payload ' +
      'in the first 3 seconds. Match the reference pacing and the target length. ' +
      'Cover every must-include detail.',
    user:
      `BRIEF: ${JSON.stringify(brief)}\n\nREFERENCE PATTERNS: ${JSON.stringify(patterns)}` +
      (critique ? `\n\nREVISE to fix this critique: ${critique}` : ''),
    mock: {
      sections: [
        { role: 'hook', text: 'Your code works on your machine. Prod? Instant death. Here\'s why.', estSec: 3 },
        { role: 'body', text: 'Nine times out of ten it\'s environment variables. Your machine has them. The server doesn\'t. Fix it in one move: containerize with Docker so the environment ships with the code.', estSec: 20 },
        { role: 'cta', text: 'Save this for the next time prod betrays you. Follow for more.', estSec: 5 },
      ],
    },
  });
  return toDraft(data.sections);
}

async function scoreDraft(
  brief: Brief,
  patterns: ReferencePatterns,
  draft: ScriptDraft,
  iteration: number,
): Promise<RubricScore> {
  const lengthMatch = Math.max(
    0,
    100 - Math.abs(draft.estDurationSec - brief.targetLengthSec) * 6,
  );
  const coverage = brief.mustInclude.every((d) =>
    draft.fullText.toLowerCase().includes(d.toLowerCase()),
  )
    ? 95
    : 60;
  // Mock climbs across iterations so the rubric story lands even with no API key
  // (live Claude scores for real; this only fires when has.anthropic() is false).
  const { data } = await claudeJson<Omit<RubricScore, 'overall' | 'lengthMatch'>>({
    system:
      'You score a reel script against a rubric, each 0-100: hookStrength (payload in first 3s), ' +
      'pacing (vs reference), detailCoverage (covers must-include list). Also give notes: ' +
      'one blunt sentence on the single weakest thing to fix. Be a harsh grader.',
    user: `BRIEF: ${JSON.stringify(brief)}\nPATTERNS: ${JSON.stringify(patterns)}\nSCRIPT: ${draft.fullText}`,
    mock: {
      hookStrength: iteration === 0 ? 60 : 88,
      pacing: iteration === 0 ? 74 : 83,
      detailCoverage: coverage,
      notes:
        iteration === 0
          ? 'Hook buries the payload behind setup — lead with the failure, not the wind-up.'
          : 'Tight. Hook lands the pain in the first line; pacing matches the reference set.',
    },
  });
  const overall = Math.round(
    data.hookStrength * 0.4 + data.pacing * 0.25 + lengthMatch * 0.15 + data.detailCoverage * 0.2,
  );
  return { ...data, lengthMatch: Math.round(lengthMatch), overall };
}

/**
 * Script loop (PRD §6): draft → self-critique vs rubric → revise,
 * up to DEFAULTS.scriptMaxIterations or until the score passes.
 */
export async function runScriptLoop(
  brief: Brief,
  patterns: ReferencePatterns,
): Promise<ScriptLoopResult> {
  const iterations: ScriptIteration[] = [];
  let critique: string | undefined;

  for (let i = 0; i <= DEFAULTS.scriptMaxIterations; i++) {
    const draft = await draftScript(brief, patterns, critique);
    const score = await scoreDraft(brief, patterns, draft, i);
    const passed = score.overall >= DEFAULTS.scriptPassThreshold;
    iterations.push({ iteration: i, draft, score, passed });
    if (passed) break;
    critique = score.notes;
  }

  return {
    iterations,
    final: iterations[iterations.length - 1].draft,
    passThreshold: DEFAULTS.scriptPassThreshold,
  };
}
