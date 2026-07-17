import Anthropic from '@anthropic-ai/sdk';
import { env, has } from '../env.js';

let client: Anthropic | null = null;
function anthropic(): Anthropic {
  if (!client) client = new Anthropic({ apiKey: env.anthropicKey });
  return client;
}

/**
 * Ask Claude for JSON matching a shape. Falls back to `mock` when no key is
 * configured (USE_FIXTURES or missing ANTHROPIC_API_KEY) so the demo never
 * hard-crashes on a network blip. Every caller passes a deterministic mock.
 */
export async function claudeJson<T>(opts: {
  system: string;
  user: string;
  mock: T;
  maxTokens?: number;
}): Promise<{ data: T; live: boolean }> {
  if (!has.anthropic()) return { data: opts.mock, live: false };

  try {
    const msg = await anthropic().messages.create({
      model: env.anthropicModel,
      max_tokens: opts.maxTokens ?? 1500,
      system: opts.system + '\nRespond with ONLY valid JSON. No prose, no code fences.',
      messages: [{ role: 'user', content: opts.user }],
    });
    const text = msg.content
      .filter((b): b is Anthropic.TextBlock => b.type === 'text')
      .map((b) => b.text)
      .join('')
      .trim();
    const json = text.replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();
    return { data: JSON.parse(json) as T, live: true };
  } catch (err) {
    console.warn('[claude] falling back to mock:', (err as Error).message);
    return { data: opts.mock, live: false };
  }
}
