import type { Transcript } from '@creo/shared';
import { env, has } from '../env.js';

const MOCK_IDEA =
  'a 30 second reel on why my code works only on my machine, kind of funny and relatable, mention environment variables and docker';

/**
 * Voice → text. Deepgram preferred (prerecorded endpoint); Whisper HTTP as
 * alternate. Accepts a raw audio buffer. Falls back to a canned idea so the
 * flow is demoable without a mic or keys.
 */
export async function transcribe(audio?: Buffer, mime = 'audio/webm'): Promise<Transcript> {
  if (!audio || !has.transcribe()) {
    return { text: MOCK_IDEA, source: 'mock', confidence: 1 };
  }

  if (env.deepgramKey) {
    try {
      const res = await fetch('https://api.deepgram.com/v1/listen?smart_format=true&punctuate=true', {
        method: 'POST',
        headers: { authorization: `Token ${env.deepgramKey}`, 'content-type': mime },
        body: new Uint8Array(audio),
      });
      if (!res.ok) throw new Error(`deepgram ${res.status}`);
      const j = (await res.json()) as any;
      const alt = j?.results?.channels?.[0]?.alternatives?.[0];
      return { text: alt?.transcript ?? MOCK_IDEA, confidence: alt?.confidence, source: 'deepgram' };
    } catch (err) {
      console.warn('[transcribe] deepgram failed:', (err as Error).message);
    }
  }

  if (env.openaiKey) {
    try {
      const form = new FormData();
      form.append('file', new Blob([new Uint8Array(audio)], { type: mime }), 'audio.webm');
      form.append('model', 'whisper-1');
      const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
        method: 'POST',
        headers: { authorization: `Bearer ${env.openaiKey}` },
        body: form,
      });
      if (!res.ok) throw new Error(`whisper ${res.status}`);
      const j = (await res.json()) as { text?: string };
      return { text: j.text ?? MOCK_IDEA, source: 'whisper' };
    } catch (err) {
      console.warn('[transcribe] whisper failed:', (err as Error).message);
    }
  }

  return { text: MOCK_IDEA, source: 'mock', confidence: 1 };
}
