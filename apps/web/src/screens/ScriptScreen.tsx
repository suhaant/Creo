import { useEffect, useRef, useState } from 'react';
import type { RubricScore } from '@creo/shared';
import { useFlow } from '../state';
import { api } from '../api';

const CRITERIA: { key: keyof RubricScore; label: string }[] = [
  { key: 'hookStrength', label: 'Hook strength (first 3s)' },
  { key: 'pacing', label: 'Pacing vs. reference' },
  { key: 'lengthMatch', label: 'Length match' },
  { key: 'detailCoverage', label: 'Detail coverage' },
];

export function ScriptScreen() {
  const { job, setJob, next } = useFlow();
  const [loading, setLoading] = useState(!job?.script);
  const [pass, setPass] = useState(0);
  const started = useRef(false);

  useEffect(() => {
    if (job?.script || started.current) return;
    started.current = true;
    api.script(job!.id).then((updated) => {
      setJob(updated);
      setPass((updated.script?.iterations.length ?? 1) - 1);
      setLoading(false);
    });
  }, [job, setJob]);

  const script = job?.script;

  if (loading || !script) {
    return (
      <div className="screen">
        <span className="eyebrow">Step 3 · Script loop</span>
        <h1 className="title">Drafting & self-critiquing…</h1>
        <div className="loading">
          <div className="spin" style={{ width: 32, height: 32, borderWidth: 3 }} />
          <p>Draft → score vs. rubric → revise</p>
        </div>
      </div>
    );
  }

  const iter = script.iterations[pass];

  return (
    <div className="screen">
      <span className="eyebrow">Step 3 · Script loop</span>
      <h1 className="title">Rubric scorecard</h1>
      <p className="subtitle">
        Claude scored its own draft, then rewrote the weak parts. Watch the score climb across passes.
      </p>

      {script.iterations.length > 1 && (
        <div className="pass-tabs">
          {script.iterations.map((it, i) => (
            <button
              key={i}
              className={`pass-tab ${i === pass ? 'active' : ''}`}
              onClick={() => setPass(i)}
            >
              Pass {i + 1} · {it.score.overall}
            </button>
          ))}
        </div>
      )}

      <div className="card">
        <div className="row between" style={{ marginBottom: 14 }}>
          <strong>Overall {iter.score.overall}</strong>
          <span className={`pass-pill ${iter.passed ? 'pass' : 'fail'}`}>
            {iter.passed ? '✓ pass' : `below ${script.passThreshold}`}
          </span>
        </div>
        <div className="rubric">
          {CRITERIA.map(({ key, label }) => (
            <div className="rubric-row" key={key}>
              <div className="rubric-head">
                <span>{label}</span>
                <span className="score">{iter.score[key] as number}</span>
              </div>
              <div className="meter">
                <span style={{ width: `${iter.score[key]}%` }} />
              </div>
            </div>
          ))}
        </div>
        {!iter.passed && <p className="notes mt">{iter.score.notes}</p>}
      </div>

      <div className="card">
        <label className="field">Final script</label>
        {script.final.sections.map((s, i) => (
          <div className="section" key={i}>
            <span className="section-tag">{s.role}</span>
            <div className={`script-body ${s.role === 'hook' ? 'hook' : ''}`}>{s.text}</div>
          </div>
        ))}
        <p className="stat" style={{ marginTop: 12, color: 'var(--muted-2)', fontSize: 12 }}>
          {script.final.wordCount} words · ~{script.final.estDurationSec}s
        </p>
      </div>

      <div className="action-bar">
        <button className="btn" onClick={next}>
          Record with teleprompter →
        </button>
      </div>
    </div>
  );
}
