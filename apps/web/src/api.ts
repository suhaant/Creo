import type { Job, Brief } from '@creo/shared';

const base = '/api';

async function j<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(base + url, init);
  if (!res.ok) throw new Error(`${init?.method ?? 'GET'} ${url} → ${res.status}`);
  return res.json() as Promise<T>;
}

export const api = {
  health: () => j<{ ok: boolean; live: Record<string, boolean> }>('/health'),
  createJob: () => j<Job>('/jobs', { method: 'POST' }),

  transcribe: (id: string, audio?: Blob) => {
    const fd = new FormData();
    if (audio) fd.append('audio', audio, 'idea.webm');
    return j<Job>(`/jobs/${id}/transcribe`, { method: 'POST', body: fd });
  },

  research: (id: string, brief: Brief) =>
    j<Job>(`/jobs/${id}/research`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ brief }),
    }),

  script: (id: string) => j<Job>(`/jobs/${id}/script`, { method: 'POST' }),

  record: (id: string, video?: Blob) => {
    const fd = new FormData();
    if (video) fd.append('video', video, 'take.webm');
    return j<Job>(`/jobs/${id}/record`, { method: 'POST', body: fd });
  },

  edit: (id: string) => j<Job>(`/jobs/${id}/edit`, { method: 'POST' }),
  retention: (id: string) => j<Job>(`/jobs/${id}/retention`, { method: 'POST' }),
  applyFixes: (id: string) => j<Job>(`/jobs/${id}/apply-fixes`, { method: 'POST' }),
  publish: (id: string) => j<Job>(`/jobs/${id}/publish`, { method: 'POST' }),
};
