import { useEffect, useRef, useState } from 'react';
import type { RetentionPrediction } from '@creo/shared';
import { useFlow } from '../state';
import { api } from '../api';

function fmt(t: number) {
  return `0:${String(Math.round(t)).padStart(2, '0')}`;
}

function Curve({ pred }: { pred: RetentionPrediction }) {
  const W = 380;
  const H = 170;
  const pad = 8;
  const maxT = pred.curve[pred.curve.length - 1]?.t || 1;
  const x = (t: number) => pad + (t / maxT) * (W - pad * 2);
  const y = (r: number) => pad + (1 - r) * (H - pad * 2);

  const line = pred.curve.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.retention).toFixed(1)}`).join(' ');
  const area = `${line} L${x(maxT)},${H - pad} L${pad},${H - pad} Z`;

  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
      <defs>
        <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="rgba(124,92,255,0.35)" />
          <stop offset="100%" stopColor="rgba(124,92,255,0)" />
        </linearGradient>
        <linearGradient id="stroke" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#ff3d81" />
          <stop offset="100%" stopColor="#7c5cff" />
        </linearGradient>
      </defs>
      {[0.25, 0.5, 0.75].map((g) => (
        <line key={g} x1={pad} x2={W - pad} y1={y(g)} y2={y(g)} stroke="rgba(255,255,255,0.06)" />
      ))}
      <path d={area} fill="url(#fill)" />
      <path d={line} fill="none" stroke="url(#stroke)" strokeWidth={2.5} strokeLinecap="round" />
      {pred.flags.map((f, i) => {
        const p = pred.curve.find((c) => c.t >= f.t) ?? pred.curve[0];
        return (
          <g key={i}>
            <circle cx={x(f.t)} cy={y(p.retention)} r={5} fill="#ff5470" stroke="#08080c" strokeWidth={2} />
            <line x1={x(f.t)} x2={x(f.t)} y1={y(p.retention)} y2={H - pad} stroke="rgba(255,84,112,0.3)" strokeDasharray="3 3" />
          </g>
        );
      })}
    </svg>
  );
}

export function RetentionScreen() {
  const { job, setJob, next } = useFlow();
  const [busy, setBusy] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (job?.retention || started.current) return;
    started.current = true;
    api.retention(job!.id).then(setJob);
  }, [job, setJob]);

  const pred = job?.retention;

  async function applyFixes() {
    setBusy(true);
    try {
      setJob(await api.applyFixes(job!.id));
    } finally {
      setBusy(false);
    }
  }

  if (!pred) {
    return (
      <div className="screen">
        <span className="eyebrow">Step 6 · Retention</span>
        <h1 className="title">Predicting drop-off…</h1>
        <div className="loading">
          <div className="spin" style={{ width: 32, height: 32, borderWidth: 3 }} />
          <p>Reading hook timing, cut pace, dead air, density</p>
        </div>
      </div>
    );
  }

  const belowThreshold = pred.score < pred.passThreshold;

  return (
    <div className="screen">
      <div className="row between">
        <div>
          <span className="eyebrow">Step 6 · Retention</span>
          <h1 className="title">Predicted drop-off</h1>
        </div>
        <div className="center">
          <div style={{ fontSize: 28, fontWeight: 800 }} className="mono">
            {Math.round(pred.predictedAvgViewThrough * 100)}%
          </div>
          <div style={{ fontSize: 10, color: 'var(--muted)' }}>avg view-through</div>
        </div>
      </div>
      <p className="subtitle">Predicted from the real edited video's structure — not pulled from Instagram.</p>

      <div className="card mt" style={{ padding: '14px 10px' }}>
        <Curve pred={pred} />
      </div>

      <div className="card">
        <div className="row between" style={{ marginBottom: 4 }}>
          <label className="field" style={{ margin: 0 }}>
            {pred.flags.length} flagged {pred.flags.length === 1 ? 'point' : 'points'}
          </label>
          <span className={`pass-pill ${belowThreshold ? 'fail' : 'pass'}`}>
            {belowThreshold ? `below ${pred.passThreshold}` : '✓ passes'}
          </span>
        </div>
        {pred.flags.length === 0 && <p className="subtitle">No drop-off risks above threshold.</p>}
        {pred.flags.map((f, i) => (
          <div className="flag-item" key={i}>
            <span className={`flag-time sev-${f.severity}`}>{fmt(f.t)}</span>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 13.5 }}>{f.reason}</div>
              <div className="flag-fix">→ {f.fix}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="action-bar">
        {pred.flags.length > 0 && (
          <button className="btn ghost" onClick={applyFixes} disabled={busy}>
            {busy ? 'Re-editing…' : 'Apply fixes'}
          </button>
        )}
        <button className="btn" onClick={next}>
          Publish →
        </button>
      </div>
    </div>
  );
}
