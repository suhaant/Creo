import { createContext, useContext, useState, type ReactNode } from 'react';
import type { Job, Stage } from '@creo/shared';
import { STAGES } from '@creo/shared';

interface FlowState {
  job: Job | null;
  setJob: (j: Job) => void;
  stage: Stage;
  stageIndex: number;
  goTo: (s: Stage) => void;
  next: () => void;
  reset: () => void;
}

const Ctx = createContext<FlowState | null>(null);

export function FlowProvider({ children }: { children: ReactNode }) {
  const [job, setJob] = useState<Job | null>(null);
  const [stage, setStage] = useState<Stage>('voice');

  const goTo = (s: Stage) => setStage(s);
  const next = () => {
    const i = STAGES.indexOf(stage);
    if (i < STAGES.length - 1) setStage(STAGES[i + 1]);
  };
  const reset = () => {
    setJob(null);
    setStage('voice');
  };

  return (
    <Ctx.Provider
      value={{ job, setJob, stage, stageIndex: STAGES.indexOf(stage), goTo, next, reset }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useFlow(): FlowState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useFlow outside provider');
  return v;
}
