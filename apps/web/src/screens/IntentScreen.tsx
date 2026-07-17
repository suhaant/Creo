import { useState } from 'react';
import type { Brief, Tone } from '@creo/shared';
import { useFlow } from '../state';
import { api } from '../api';

const TONES: Tone[] = ['energetic', 'deadpan', 'educational', 'story', 'hype'];

export function IntentScreen() {
  const { job, setJob, next } = useFlow();
  const [brief, setBrief] = useState<Brief>(
    job?.brief ?? { idea: '', tone: 'energetic', targetLengthSec: 30, mustInclude: [], niche: 'tech' },
  );
  const [newDetail, setNewDetail] = useState('');
  const [busy, setBusy] = useState(false);

  function update<K extends keyof Brief>(k: K, v: Brief[K]) {
    setBrief((b) => ({ ...b, [k]: v }));
  }

  async function generate() {
    setBusy(true);
    try {
      const updated = await api.research(job!.id, brief);
      setJob(updated);
      next();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="screen">
      <span className="eyebrow">Step 2 · Intent</span>
      <h1 className="title">Review your brief</h1>
      <p className="subtitle">Claude parsed what you said. Edit anything before we research the niche.</p>

      <div className="card mt">
        <label className="field">Idea</label>
        <textarea
          className="inp"
          rows={2}
          value={brief.idea}
          onChange={(e) => update('idea', e.target.value)}
        />

        <label className="field" style={{ marginTop: 16 }}>
          Tone
        </label>
        <div className="tags">
          {TONES.map((t) => (
            <button
              key={t}
              className="tag"
              style={
                brief.tone === t
                  ? { background: 'var(--grad-soft)', borderColor: 'var(--border-strong)', color: 'var(--text)' }
                  : undefined
              }
              onClick={() => update('tone', t)}
            >
              {t}
            </button>
          ))}
        </div>

        <label className="field" style={{ marginTop: 16 }}>
          Target length · {brief.targetLengthSec}s
        </label>
        <input
          type="range"
          min={15}
          max={90}
          step={5}
          value={brief.targetLengthSec}
          onChange={(e) => update('targetLengthSec', Number(e.target.value))}
          style={{ width: '100%', accentColor: 'var(--accent)' }}
        />

        <label className="field" style={{ marginTop: 16 }}>
          Must include
        </label>
        <div className="tags">
          {brief.mustInclude.map((d, i) => (
            <span key={i} className="tag">
              {d}
              <button onClick={() => update('mustInclude', brief.mustInclude.filter((_, j) => j !== i))}>
                ×
              </button>
            </span>
          ))}
        </div>
        <div className="row mt-s">
          <input
            className="inp"
            placeholder="Add a detail…"
            value={newDetail}
            onChange={(e) => setNewDetail(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && newDetail.trim()) {
                update('mustInclude', [...brief.mustInclude, newDetail.trim()]);
                setNewDetail('');
              }
            }}
          />
        </div>
      </div>

      <div className="action-bar">
        <button className="btn" onClick={generate} disabled={busy || !brief.idea}>
          {busy ? 'Researching 2 tech reels…' : 'Research niche & generate script →'}
        </button>
      </div>
    </div>
  );
}
