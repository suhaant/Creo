import { nanoid } from 'nanoid';
import type { Job, Stage } from '@creo/shared';

/** In-memory job store. One process, hackathon scope — swap for S3/Dynamo later. */
const jobs = new Map<string, Job>();

export function createJob(): Job {
  const now = new Date().toISOString();
  const job: Job = {
    id: nanoid(10),
    stage: 'voice',
    status: 'idle',
    createdAt: now,
    updatedAt: now,
  };
  jobs.set(job.id, job);
  return job;
}

export function getJob(id: string): Job | undefined {
  return jobs.get(id);
}

export function patchJob(id: string, patch: Partial<Job> & { stage?: Stage }): Job {
  const job = jobs.get(id);
  if (!job) throw new Error(`job ${id} not found`);
  Object.assign(job, patch, { updatedAt: new Date().toISOString() });
  jobs.set(id, job);
  return job;
}
