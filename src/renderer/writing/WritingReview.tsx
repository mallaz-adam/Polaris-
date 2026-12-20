import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { manuscriptSamples, roomStudies, type RoomStudy, type SampleId } from './manuscripts';
import { createDraft } from './draft';
import { anchorReadingLine } from './typography';
import { WritingRoom } from './WritingRoom';
import { EmberStudio, StudyContext, initialStudy } from './EmberSettings';
import { CanvasControls, LivingCanvas } from './canvas/LivingCanvas';
import { initialCanvas } from './canvas/SceneGallery';
import type { InteractionState } from './useWritingChrome';
import { SoundReviewScope, WritingSoundControls } from './sound/WritingSound';

const readingPassages: readonly SampleId[] = ['reflection', 'dialogue'];
const interactionStates = ['presence', 'writing', 'solitude'] as const;

export function createReviewDrafts() {
  return new Map(manuscriptSamples.map(({ id, title, body }) => [
    id, createDraft(`review-${id}`, title, body, 'study'),
  ]));
}

export function WritingReview({ drafts, onClose, onMotion, onIdentity, spellCheck, onSpellCheckChange, flow, onFlowChange }: {
  drafts: ReturnType<typeof createReviewDrafts>;
  onClose: () => void;
  onMotion: () => void;
  onIdentity: () => void;
  spellCheck: boolean;
  onSpellCheckChange: (enabled: boolean) => void;
  flow: boolean;
  onFlowChange: (enabled: boolean) => void;
}) {
  const [study, setStudy] = useState<RoomStudy>('literary');
  const [sample, setSample] = useState<SampleId>('short');
  const [grain, setGrain] = useState(false);
  const [refined, setRefined] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const restoreLine = useRef<(() => void) | undefined>(undefined);
  const [expanded, setExpanded] = useState(false);
  const [diagnostic, setDiagnostic] = useState(false);
  const [studio, setStudio] = useState(false);
  const [soundStudio, setSoundStudio] = useState(false);
  const [settings, setSettings] = useState(initialStudy);
  const [canvasOpen, setCanvasOpen] = useState(false);
  const [canvas, setCanvas] = useState(initialCanvas);
  const [preview, setPreview] = useState<InteractionState>();
  const replayTimers = useRef<number[]>([]);
  const draft = drafts.get(sample)!;
  const comparing = readingPassages.includes(sample);

  const selectPreview = useCallback((state?: InteractionState) => {
    replayTimers.current.forEach((timer) => window.clearTimeout(timer));
    replayTimers.current = [];
    setPreview(state);
  }, []);

  useEffect(() => () => replayTimers.current.forEach((timer) => window.clearTimeout(timer)), []);

  useLayoutEffect(() => {
    restoreLine.current?.();
    restoreLine.current = undefined;
  }, [refined]);

  // Same passage, same reading position: hold the line in view across the reflow.
  function compare(next: boolean) {
    const room = stage.current?.querySelector<HTMLElement>('.writing-room');
    if (next === refined || !room) return;
    restoreLine.current = anchorReadingLine(room, draft);
    setRefined(next);
  }

  function replayStates() {
    selectPreview('presence');
    replayTimers.current = [
      window.setTimeout(() => setPreview('writing'), 700),
      window.setTimeout(() => setPreview('solitude'), 1850),
      window.setTimeout(() => setPreview('presence'), 3050),
      window.setTimeout(() => selectPreview(), 3900),
    ];
  }

  return (
    <SoundReviewScope><main className="writing-review" data-expanded={expanded || undefined}>
      {!expanded && <header className="writing-review-header">
        <div className="motion-heading">
          <h1>Writing room review</h1>
          <nav aria-label="Review views">
            <button className="review-link" type="button" onClick={onMotion}>Motion review</button>
            <button className="review-link" type="button" aria-pressed={canvasOpen}
              onMouseDown={e => e.preventDefault()} onClick={() => setCanvasOpen(!canvasOpen)}>Living canvas</button>
            <button className="review-link" type="button" onClick={onIdentity}>Identity studio</button>
            <button className="review-link" type="button" onClick={onClose}>Writing room</button>
          </nav>
        </div>
        <div className="writing-review-tools">
          <div className="segmented" role="group" aria-label="Layout study">
            {roomStudies.map((option) => (
              <button type="button" key={option.id} aria-pressed={study === option.id} onClick={() => setStudy(option.id)}>{option.name}</button>
            ))}
          </div>
          <div className="segmented" role="group" aria-label="Sample manuscript">
            {manuscriptSamples.filter(({ id }) => !readingPassages.includes(id)).map((option) => (
              <button type="button" key={option.id} aria-pressed={sample === option.id} onClick={() => setSample(option.id)}>{option.name}</button>
            ))}
          </div>
          <div className="segmented" role="group" aria-label="Surface finish">
            <button type="button" aria-pressed={!grain} onClick={() => setGrain(false)}>Flat</button>
            <button type="button" aria-pressed={grain} onClick={() => setGrain(true)}>Grain</button>
          </div>
          <div className="segmented" onMouseDown={e => e.preventDefault()}>
            <button type="button" aria-pressed={diagnostic} onClick={() => setDiagnostic(!diagnostic)}>Caret diagnostic</button>
          </div>
          <button type="button" className="replay-button" onClick={() => setExpanded(true)}>Full preview</button>
        </div>
        <div className="writing-review-tools">
          <div className="segmented" role="group" aria-label="Interaction state">
            <button type="button" aria-pressed={!preview} onClick={() => selectPreview()}>Live</button>
            {interactionStates.map((state) => (
              <button type="button" key={state} aria-pressed={preview === state} onClick={() => selectPreview(state)}>
                {state[0]?.toUpperCase()}{state.slice(1)}
              </button>
            ))}
          </div>
          <button className="review-link" type="button" onClick={replayStates}>Replay states</button>
          <button className="review-link" type="button" aria-pressed={studio} onMouseDown={e => e.preventDefault()} onClick={() => setStudio(!studio)}>Amber Ember studio</button>
          <button className="review-link sound-studio-link" type="button" aria-pressed={soundStudio}
            onClick={() => setSoundStudio(!soundStudio)}>Amber Resonance Studio</button>
          <button className="review-link" type="button" aria-pressed={comparing}
            onClick={() => setSample(comparing ? 'short' : 'reflection')}>Reading comparison</button>
        </div>
        {canvasOpen && <CanvasControls settings={canvas} change={part => setCanvas(now => ({ ...now, ...part }))} />}
        {comparing && <div className="writing-review-tools">
          <div className="segmented" role="group" aria-label="Reading passage">
            {manuscriptSamples.filter(({ id }) => readingPassages.includes(id)).map((option) => (
              <button type="button" key={option.id} aria-pressed={sample === option.id} onClick={() => setSample(option.id)}>{option.name}</button>
            ))}
          </div>
          <div className="segmented" role="group" aria-label="Philosopher and Novelist refinement" onMouseDown={e => e.preventDefault()}>
            <button type="button" aria-pressed={!refined} onClick={() => compare(false)}>Original</button>
            <button type="button" aria-pressed={refined} onClick={() => compare(true)}>Refined</button>
          </div>
        </div>}
        {studio && <EmberStudio value={settings} change={setSettings} />}
        {soundStudio && <section className="sound-studio" aria-label="Amber Resonance Studio">
          <WritingSoundControls studio />
        </section>}
      </header>}
      <div className="writing-review-frame">
      <LivingCanvas settings={canvas} sample={sample} />
      <div className="writing-review-stage" data-writing-scrollport key={sample} ref={stage}>
        <StudyContext.Provider value={studio ? settings : null}>
          <WritingRoom draft={draft} study={study} grain={grain} refined={comparing && refined} diagnostic={diagnostic} showEmber={!studio && sample !== 'blank'}
            preview={preview} clearPreview={selectPreview} spellCheck={spellCheck} onSpellCheckChange={onSpellCheckChange} flow={flow} onFlowChange={onFlowChange}
            onReview={expanded ? () => setExpanded(false) : undefined} />
        </StudyContext.Provider>
      </div>
      </div>
    </main></SoundReviewScope>
  );
}
