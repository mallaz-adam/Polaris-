import { useEffect, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import { EntranceExperience, type OpeningRun } from './entrance/EntranceExperience';
import { timings, useReducedMotion } from './entrance/playback';
import { IdentityStudio } from './studio/IdentityStudio';
import { WritingRoom } from './writing/WritingRoom';
import { createReviewDrafts, WritingReview } from './writing/WritingReview';
import { initialCanvas, LivingCanvas } from './writing/canvas/LivingCanvas';
import type { CanvasPreference } from './library/preferences';
import type { ManuscriptLibrary } from './library/ManuscriptLibrary';

const reviewEnabled = window.location.hash === '#writing-review';

function WritingComposition() {
  return (
    <article className="writing-composition">
      <h1>The hour before sleep</h1>
      <p>The house had gone quiet. At the window, the last light had left the fields, and the glass held only the reflection of the room.</p>
      <p>I let the dark settle before I reached for a word.</p>
      <span className="amber-ember" aria-hidden="true" />
    </article>
  );
}

function MotionReview({ onClose, onIdentity }: { onClose: () => void; onIdentity: () => void }) {
  const [timing, setTiming] = useState<typeof timings[number]>(timings[1]);
  const [run, setRun] = useState<OpeningRun>();
  const reduced = useReducedMotion();

  return (
    <main className="motion-review">
      <header className="motion-heading">
        <h1>Motion review</h1>
        <nav aria-label="Review views">
          <button className="review-link" type="button" onClick={onIdentity}>Identity studio</button>
          <button className="review-link" type="button" onClick={onClose}>Writing room review</button>
        </nav>
      </header>
      <div className="motion-tools">
        <div className="segmented timing-options" role="group" aria-label="Entrance timing">
          {timings.map((option) => (
            <button
              key={option.id} type="button" aria-pressed={option.id === timing.id}
              onClick={() => setTiming(option)}
            >
              {option.name}<span>{option.duration / 1000}s</span>
            </button>
          ))}
        </div>
        {reduced && <p className="motion-note" role="status">Reduced motion is on.</p>}
        <button className="replay-button" type="button" disabled={reduced} onClick={() => setRun({ duration: timing.duration })}>
          Replay entrance
        </button>
      </div>
      <EntranceExperience run={run} review>
        <WritingComposition />
      </EntranceExperience>
    </main>
  );
}

export function App({ library }: { library: ManuscriptLibrary }) {
  const [view, setView] = useState<'writing' | 'review' | 'motion' | 'identity'>('writing');
  const [launch, setLaunch] = useState<OpeningRun | undefined>({ duration: timings[1].duration });
  const draft = useSyncExternalStore(library.subscribe, library.draft);
  const [reviewDrafts] = useState(createReviewDrafts);
  const [spellCheck, changeSpellCheck] = useState(library.preferences.spellCheck);

  const [flow, changeFlow] = useState(library.preferences.flow);
  const { canvas } = draft; // Each manuscript keeps its own painting
  const [, repaint] = useReducer((count: number) => count + 1, 0);
  // Nothing is loaded until a painting is chosen. Afterwards it stays mounted, so it can fade away.
  const painted = useRef(false);
  if (canvas.mode !== 'off') painted.current = true;

  function setFlow(enabled: boolean) {
    changeFlow(enabled);
    library.remember({ flow: enabled });
  }

  function setCanvas(value: CanvasPreference) {
    draft.canvas = value;
    repaint();
    library.remember({ canvas: value });
    library.touch(false);
  }

  function setSpellCheck(enabled: boolean) {
    changeSpellCheck(enabled);
    library.remember({ spellCheck: enabled });
  }

  useEffect(() => {
    function saveOnShortcut(event: KeyboardEvent) {
      if (event.code !== 'KeyS' || !event.ctrlKey || event.altKey || event.shiftKey || event.metaKey) return;
      event.preventDefault();
      if (!event.repeat && !event.isComposing) void library.confirm();
    }
    document.addEventListener('keydown', saveOnShortcut);
    return () => document.removeEventListener('keydown', saveOnShortcut);
  }, [library]);

  if (view === 'identity') {
    return <IdentityStudio onBack={() => setView('motion')} />;
  }

  if (view === 'motion') {
    return <MotionReview onClose={() => setView('review')} onIdentity={() => setView('identity')} />;
  }

  if (view === 'review') {
    return <WritingReview drafts={reviewDrafts} spellCheck={spellCheck} onSpellCheckChange={setSpellCheck} flow={flow} onFlowChange={setFlow} onClose={() => setView('writing')}
      onMotion={() => setView('motion')} onIdentity={() => setView('identity')} />;
  }

  function openReview() {
    setLaunch(undefined);
    setView('review');
  }

  return (
    <main className="writing-preview">
      <EntranceExperience run={launch} backdrop={painted.current && <LivingCanvas settings={{ ...initialCanvas, ...canvas }} sample={draft.id} />}>
        <WritingRoom key={draft.id} draft={draft} library={library} spellCheck={spellCheck} onSpellCheckChange={setSpellCheck}
          flow={flow} onFlowChange={setFlow} canvas={{ value: canvas, change: setCanvas }}
          onReview={reviewEnabled ? openReview : undefined} />
      </EntranceExperience>
    </main>
  );
}
