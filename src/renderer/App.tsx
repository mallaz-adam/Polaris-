import { lazy, Suspense, useEffect, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import { EntranceExperience, type OpeningRun } from './entrance/EntranceExperience';
import { opening, timings, useReducedMotion } from './entrance/playback';
import { WritingRoom } from './writing/WritingRoom';
import type { CanvasPreference } from './library/preferences';
import type { ManuscriptLibrary } from './library/ManuscriptLibrary';
import { ArticleView } from './article/ArticleView';

// Everyday writing never waits for the scenes. They are read when one is first chosen.
const LivingCanvas = lazy(() => import('./writing/canvas/LivingCanvas').then((module) => ({ default: module.LivingCanvas })));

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
  const [timing, setTiming] = useState<typeof timings[number]>(opening);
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

export function App({ library, review }: { library: ManuscriptLibrary; review?: typeof import('./review') }) {
  const [view, setView] = useState<'writing' | 'review' | 'motion' | 'identity'>('writing');
  const [launch, setLaunch] = useState<OpeningRun | undefined>({ duration: opening.duration });
  const draft = useSyncExternalStore(library.subscribe, library.draft);
  const { reading, visit } = useSyncExternalStore(library.subscribe, library.place);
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

  if (review && view === 'identity') {
    return <review.IdentityStudio onBack={() => setView('motion')} />;
  }

  if (view === 'motion') {
    return <MotionReview onClose={() => setView('review')} onIdentity={() => setView('identity')} />;
  }

  if (review && view === 'review') {
    return <review.WritingReview drafts={review.drafts} spellCheck={spellCheck} onSpellCheckChange={setSpellCheck} flow={flow} onFlowChange={setFlow} onClose={() => setView('writing')}
      onMotion={() => setView('motion')} onIdentity={() => setView('identity')} />;
  }

  function openReview() {
    setLaunch(undefined);
    setView('review');
  }

  return (
    <main className="writing-preview">
      {/* While a finished piece is read, the page waits underneath exactly where it was left. */}
      <div className="writing-place" inert={reading}>
      <EntranceExperience run={launch} backdrop={painted.current && <Suspense><LivingCanvas settings={{ ...canvas, paused: reading }} sample={`${draft.id} ${visit}`} /></Suspense>}>
        <WritingRoom key={`${draft.id} ${visit}`} draft={draft} library={library} spellCheck={spellCheck} onSpellCheckChange={setSpellCheck}
          flow={flow} onFlowChange={setFlow} canvas={{ value: canvas, change: setCanvas }}
          onReview={review ? openReview : undefined} />
      </EntranceExperience>
      </div>
      {reading && draft.finished && <ArticleView key={draft.id} library={library} draft={draft} finished={draft.finished} />}
    </main>
  );
}
