import { useRef, useState } from 'react';
import { useFlow } from '../state';
import { api } from '../api';

export function VoiceScreen() {
  const { setJob, next } = useFlow();
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [heard, setHeard] = useState('');
  const recRef = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);

  async function toggle() {
    if (recording) {
      recRef.current?.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunks.current = [];
      rec.ondataavailable = (e) => chunks.current.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        submit(new Blob(chunks.current, { type: 'audio/webm' }));
      };
      recRef.current = rec;
      rec.start();
      setRecording(true);
      setHeard('');
    } catch {
      // no mic / denied — fall back to the canned example idea
      submit(undefined);
    }
  }

  async function submit(audio?: Blob) {
    setRecording(false);
    setBusy(true);
    try {
      const job = await api.createJob();
      const withBrief = await api.transcribe(job.id, audio);
      setHeard(withBrief.transcript?.text ?? '');
      setJob(withBrief);
      setTimeout(next, 700); // let the transcript land before advancing
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="screen">
      <div className="row between">
        <div className="brand">
          <div className="mark">
            <span className="msym fill">movie_filter</span>
          </div>
          <div>
            <div className="name">Creo</div>
            <div className="sub">Studio</div>
          </div>
        </div>
        <span className="chip">
          <span className="dot" /> tech
        </span>
      </div>
      <h1 className="title" style={{ marginTop: 26 }}>
        Describe the reel you want to make.
      </h1>
      <p className="subtitle">
        One voice prompt in — a publish-ready Reel out, that already knows where it'll lose viewers.
      </p>

      <div className="mic-wrap">
        <button className={`mic ${recording ? 'recording' : ''}`} onClick={toggle} disabled={busy}>
          {busy ? (
            <div className="spin" style={{ width: 34, height: 34, borderWidth: 3 }} />
          ) : (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="9" y="2" width="6" height="12" rx="3" fill="currentColor" stroke="none" />
              <path d="M5 11a7 7 0 0 0 14 0M12 18v3" strokeLinecap="round" />
            </svg>
          )}
        </button>
        <div className="live-transcript">
          {heard ? (
            <span>"{heard}"</span>
          ) : recording ? (
            <span className="placeholder">Listening… tap to finish</span>
          ) : busy ? (
            <span className="placeholder">Transcribing…</span>
          ) : (
            <span className="placeholder">Tap the mic and describe your reel</span>
          )}
        </div>
      </div>
    </div>
  );
}
