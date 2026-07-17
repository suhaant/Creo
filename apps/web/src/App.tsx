import { STAGES, type Stage } from '@creo/shared';
import { useFlow } from './state';
import { VoiceScreen } from './screens/VoiceScreen';
import { IntentScreen } from './screens/IntentScreen';
import { ScriptScreen } from './screens/ScriptScreen';
import { RecordScreen } from './screens/RecordScreen';
import { EditScreen } from './screens/EditScreen';
import { RetentionScreen } from './screens/RetentionScreen';
import { PublishScreen } from './screens/PublishScreen';

const STEP_LABELS: Record<Stage, string> = {
  voice: 'Idea',
  intent: 'Brief',
  script: 'Script',
  record: 'Record',
  edit: 'Edit',
  retention: 'Retain',
  publish: 'Publish',
};

const SCREENS: Record<Stage, () => JSX.Element> = {
  voice: VoiceScreen,
  intent: IntentScreen,
  script: ScriptScreen,
  record: RecordScreen,
  edit: EditScreen,
  retention: RetentionScreen,
  publish: PublishScreen,
};

export function App() {
  const { stage, stageIndex, goTo } = useFlow();
  const Screen = SCREENS[stage];

  return (
    <div className="shell">
      <Screen />
      <nav className="stepbar">
        {STAGES.map((s, i) => (
          <div
            key={s}
            className={`step ${i === stageIndex ? 'active' : ''} ${i < stageIndex ? 'done' : ''}`}
            onClick={() => i <= stageIndex && goTo(s)}
          >
            <span className="node" />
            <span className="lbl">{STEP_LABELS[s]}</span>
          </div>
        ))}
      </nav>
    </div>
  );
}
