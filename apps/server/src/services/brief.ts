import type { Brief, ReferencePatterns, ReferenceReel, Transcript } from '@creo/shared';
import { NICHE, DEFAULTS } from '@creo/shared';
import { claudeJson } from './claude.js';

/** Transcript → structured brief (PRD §5 step 2). Niche is fixed to tech. */
export async function extractBrief(t: Transcript): Promise<Brief> {
  const { data } = await claudeJson<Omit<Brief, 'niche'>>({
    system:
      'You extract a short-form video brief from a creator speaking their idea. ' +
      'Fields: idea (one clean sentence), tone (one of energetic|deadpan|educational|story|hype), ' +
      'targetLengthSec (integer seconds they asked for, default 30), ' +
      'mustInclude (array of concrete details they said the video must mention).',
    user: `Creator said: "${t.text}"`,
    mock: {
      idea: 'Why my code works only on my machine — and the fix',
      tone: 'energetic',
      targetLengthSec: DEFAULTS.targetLengthSec,
      mustInclude: ['environment variables', 'docker'],
    },
  });
  return { ...data, niche: NICHE };
}

/** Reference reels → text-level patterns (PRD §5 step 3). Not visual analysis. */
export async function extractPatterns(reels: ReferenceReel[]): Promise<ReferencePatterns> {
  const corpus = reels
    .map((r, i) => `Reel ${i + 1}\ncaption: ${r.caption}\ntranscript: ${r.transcript ?? '(none)'}`)
    .join('\n\n');

  const { data } = await claudeJson<ReferencePatterns>({
    system:
      'You analyze short-form tech reels and extract TEXT-LEVEL patterns only. ' +
      'Return: hookStyle, pacing, structure, cta (each one short sentence), and ' +
      'notes (array of 3-5 concrete, reusable bullets a scriptwriter can copy).',
    user: corpus,
    mock: {
      hookStyle: 'Cold open with a relatable failure ("POV: your code works on your machine but not prod")',
      pacing: 'Fast — one idea per beat, payload inside the first 3 seconds',
      structure: 'Hook → problem → single concrete fix → save/follow CTA',
      cta: 'Imperative + benefit ("Save this for when you panic")',
      notes: [
        'Lead with the pain, not the topic',
        'One fix per reel, shown not told',
        'End on a save/follow imperative tied to a future need',
        'Keep sentences under ~10 words for density',
      ],
    },
  });
  return data;
}
