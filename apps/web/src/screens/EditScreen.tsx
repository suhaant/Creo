import { useEffect, useRef, useState } from 'react';
import type { EditStep } from '@creo/shared';
import { useFlow } from '../state';
import { api } from '../api';

const ORDER: { step: EditStep; label: string }[] = [
  { step: 'captions', label: 'Captions' },
  { step: 'silence', label: 'Silence trim' },
  { step: 'music', label: 'Music bed' },
  { step: 'cards', label: 'Intro / outro cards' },
];

export function EditScreen() {
  const { job, setJob, next } = useFlow();
  const [revealed, setRevealed] = useState(0); // how many checks have flipped
  const [done, setDone] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    api.edit(job!.id).then((updated) => {
      setJob(updated);
      // flip checks in sequence for the "checklist" beat
      ORDER.forEach((_, i) =>
        setTimeout(() => {
          setRevealed(i + 1);
          if (i === ORDER.length - 1) setDone(true);
        }, 600 * (i + 1)),
      );
    });
  }, [job, setJob]);

  const checks = job?.edit?.checks ?? [];

  return (
    <div className="screen">
      <span className="eyebrow">Step 5 · Edit loop</span>
      <h1 className="title">Editing your footage</h1>
      <p className="subtitle">
        Each step self-checks. A failed check re-runs ffmpeg with adjusted params.
        {job?.edit && job.edit.attempts > 1 && (
          <strong style={{ color: 'var(--cyan)' }}> Caught a flaw on pass 1 → re-ran.</strong>
        )}
      </p>

      <div className="card mt">
        {ORDER.map((row, i) => {
          const check = checks.find((c) => c.step === row.step);
          const isDone = i < revealed && check;
          const isRunning = i === revealed && !done;
          return (
            <div key={row.step} className={`check ${isDone ? 'done' : ''} ${isRunning ? 'running' : ''}`}>
              <div className="box">{isDone ? '✓' : isRunning ? <div className="spin" /> : i + 1}</div>
              <div style={{ flex: 1 }}>
                <div className="label">{row.label}</div>
                {isDone && check && <div className="detail">{check.detail}</div>}
              </div>
            </div>
          );
        })}
      </div>

      <div className="action-bar">
        <button className="btn" onClick={next} disabled={!done}>
          {done ? 'Predict retention →' : 'Editing…'}
        </button>
      </div>
    </div>
  );
}
