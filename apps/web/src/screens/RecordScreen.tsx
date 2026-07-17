import { useEffect, useRef, useState } from 'react';
import { useFlow } from '../state';
import { api } from '../api';

export function RecordScreen() {
  const { job, setJob, next } = useFlow();
  const videoRef = useRef<HTMLVideoElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [camReady, setCamReady] = useState(false);

  const script = job?.script?.final;
  const durationSec = script?.estDurationSec ?? 30;

  useEffect(() => {
    let active = true;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'user' }, audio: true })
      .then((stream) => {
        if (!active) return stream.getTracks().forEach((t) => t.stop());
        streamRef.current = stream;
        setCamReady(true); // triggers render; effect below attaches the stream
      })
      .catch(() => setCamReady(false));
    return () => {
      active = false;
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // attach the stream once the <video> is mounted (it's always rendered)
  useEffect(() => {
    if (camReady && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [camReady]);

  function startScroll() {
    const el = scrollRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.clientHeight;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / (durationSec * 1000));
      el.scrollTop = distance * p;
      if (p < 1 && recording) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  function toggle() {
    if (recording) {
      recRef.current?.stop();
      return;
    }
    const stream = streamRef.current;
    if (stream) {
      const rec = new MediaRecorder(stream);
      chunks.current = [];
      rec.ondataavailable = (e) => chunks.current.push(e.data);
      rec.onstop = () => finish(new Blob(chunks.current, { type: 'video/webm' }));
      recRef.current = rec;
      rec.start();
      setRecording(true);
      requestAnimationFrame(startScroll);
    } else {
      finish(undefined); // no camera — proceed with mocked edit path
    }
  }

  async function finish(video?: Blob) {
    setRecording(false);
    setBusy(true);
    try {
      const updated = await api.record(job!.id, video);
      setJob(updated);
      next();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="screen" style={{ paddingBottom: 90 }}>
      <span className="eyebrow">Step 4 · Record</span>
      <h1 className="title" style={{ fontSize: 22, marginBottom: 14 }}>
        Teleprompter
      </h1>

      <div className="viewfinder">
        {/* video is ALWAYS rendered so the stream attaches; fallback overlays it */}
        <video ref={videoRef} autoPlay muted playsInline />
        {!camReady && (
          <div className="cam-fallback">
            <p>Camera unavailable — you can still continue</p>
          </div>
        )}
        {recording && (
          <div className="rec-dot">
            <span className="d" /> REC
          </div>
        )}
        <div className="teleprompter">
          <div className="teleprompter-inner" ref={scrollRef} style={{ height: '100%', overflow: 'hidden' }}>
            {script?.fullText ?? 'Your script scrolls here.'}
          </div>
        </div>
      </div>

      <div className="action-bar">
        <button className={`btn ${recording ? 'ghost' : ''}`} onClick={toggle} disabled={busy}>
          <span className="msym fill" style={{ fontSize: 20 }}>
            {recording ? 'stop_circle' : 'videocam'}
          </span>
          {busy ? 'Uploading take…' : recording ? 'Stop & continue' : 'Start recording'}
        </button>
      </div>
    </div>
  );
}
