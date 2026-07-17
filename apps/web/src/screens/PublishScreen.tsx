import { useState } from 'react';
import { useFlow } from '../state';
import { api } from '../api';

export function PublishScreen() {
  const { job, setJob, reset } = useFlow();
  const [busy, setBusy] = useState(false);
  const published = !!job?.publish?.ready;

  async function publish() {
    setBusy(true);
    try {
      setJob(await api.publish(job!.id));
    } finally {
      setBusy(false);
    }
  }

  const v = job?.validation;

  return (
    <div className="screen">
      <span className="eyebrow">Step 7 · Publish</span>
      <h1 className="title">{published ? 'Ready to publish' : 'Publish preview'}</h1>
      <div className="row mt-s">
        <span className="badge-mock">◆ Mocked</span>
        <span className="subtitle" style={{ margin: 0 }}>
          Live posting needs Meta app review — gated & simulated, stated openly.
        </span>
      </div>

      <div className="phone">
        <div className="ig-top">
          <div className="ig-av" />
          <span>your.handle</span>
        </div>
        <div className="ig-body">{published ? '✅' : '🎬'}</div>
      </div>

      <div className="card mt">
        <label className="field">Caption</label>
        <div style={{ fontSize: 14, lineHeight: 1.5 }}>
          {job?.publish?.caption ?? `${job?.brief?.idea ?? ''} #tech #coding`}
        </div>
      </div>

      {published && job?.publish?.gate && (
        <div className="card">
          <div className="row between">
            <div>
              <label className="field" style={{ margin: 0 }}>
                Access gate · Pomerium
              </label>
              <div style={{ fontSize: 13, marginTop: 4 }}>
                <span style={{ color: 'var(--cyan)' }}>✓ allowed</span> · {job.publish.gate.identity}
              </div>
            </div>
            <span className="badge-mock">
              {job.publish.gate.mode === 'pomerium' ? '◆ Verified' : '◆ Mock gate'}
            </span>
          </div>
        </div>
      )}

      {published && v && (
        <div className="card">
          <div className="row between">
            <label className="field" style={{ margin: 0 }}>
              Post-publish check
            </label>
            <span className="badge-mock">◆ Simulated watch-time</span>
          </div>
          <div className="row between mt-s">
            <div>
              <div style={{ fontSize: 11, color: 'var(--muted)' }}>Predicted</div>
              <div className="mono" style={{ fontSize: 22, fontWeight: 700 }}>
                {Math.round(v.predictedAvgViewThrough * 100)}%
              </div>
            </div>
            <div style={{ fontSize: 20, color: 'var(--muted-2)' }}>vs</div>
            <div>
              <div style={{ fontSize: 11, color: 'var(--muted)' }}>Actual (IG API)</div>
              <div className="mono" style={{ fontSize: 22, fontWeight: 700, color: 'var(--cyan)' }}>
                {Math.round(v.actualAvgViewThrough * 100)}%
              </div>
            </div>
            <div>
              <div style={{ fontSize: 11, color: 'var(--muted)' }}>Error</div>
              <div className="mono" style={{ fontSize: 22, fontWeight: 700 }}>
                {v.error > 0 ? '+' : ''}
                {Math.round(v.error * 100)}%
              </div>
            </div>
          </div>
          <p className="notes mt">
            Predictor weights recalibrated for the next video: {Object.entries(v.recalibration).map(([k, val]) => `${k} ${val > 0 ? '+' : ''}${val}`).join(', ')}
          </p>
        </div>
      )}

      <div className="action-bar">
        {published ? (
          <button className="btn ghost" onClick={reset}>
            Start a new reel
          </button>
        ) : (
          <button className="btn" onClick={publish} disabled={busy}>
            {busy ? 'Publishing…' : '🔒 Ready to publish'}
          </button>
        )}
      </div>
    </div>
  );
}
