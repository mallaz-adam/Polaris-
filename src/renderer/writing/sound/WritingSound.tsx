import { createContext, useContext, useEffect, useEffectEvent, useState, useSyncExternalStore, type CSSProperties, type MouseEvent, type ReactNode, type RefObject } from 'react';
import { defaultSound, personalities, soundActions, WritingAudio, type SoundAction, type SoundScope, type SoundSettings } from './writingAudio';
import './writing-sound.css';

const AudioController = createContext<WritingAudio | null>(null);
const AudioScope = createContext<SoundScope>('writing');
const comparison: readonly SoundAction[] = [
  'character', 'character', 'space', 'character', 'character', 'deletion', 'character', 'paragraph', 'character',
];

// A sentence that begins slowly, gathers speed and comes to rest.
const sentence: readonly SoundAction[] = ['character', 'character', 'character', 'space', 'character', 'character', 'character', 'character', 'space',
  'character', 'character', 'character', 'character', 'character', 'space', 'character', 'character', 'character', 'paragraph'];
const gathering = (index: number) => index === sentence.length - 2 ? 380 : Math.max(75, 250 - index * 17);

function useAudioController() {
  const controller = useContext(AudioController);
  if (!controller) throw new Error('Writing sound requires its audio provider.');
  return controller;
}

export function WritingSoundProvider({ children, initial, onChange }: {
  children: ReactNode;
  initial: SoundSettings;
  onChange: (settings: SoundSettings) => void;
}) {
  const [controller] = useState(() => new WritingAudio(initial));
  const report = useEffectEvent(onChange);
  useEffect(() => {
    // Decode the remembered voice now, so the first word is not silent.
    const restored = controller.settings('writing');
    if (restored.enabled) controller.set('writing', restored);
    let last = restored;
    return controller.subscribe(() => {
      const settings = controller.settings('writing');
      if (settings !== last) report(last = settings);
    });
  }, [controller]);
  useEffect(() => {
    const stopWhenHidden = () => { if (document.hidden) controller.stop(); };
    window.addEventListener('blur', controller.stop);
    document.addEventListener('visibilitychange', stopWhenHidden);
    return () => {
      window.removeEventListener('blur', controller.stop);
      document.removeEventListener('visibilitychange', stopWhenHidden);
      controller.dispose();
    };
  }, [controller]);

  return <AudioController.Provider value={controller}>{children}</AudioController.Provider>;
}

export function SoundReviewScope({ children }: { children: ReactNode }) {
  return <AudioScope.Provider value="studio">{children}</AudioScope.Provider>;
}

export function useNativeWritingSound(root: RefObject<HTMLElement | null>) {
  const controller = useAudioController();
  const scope = useContext(AudioScope);
  useEffect(() => {
    if (root.current) return controller.listen(root.current, scope);
  }, [controller, root, scope]);
}

function keepInsertion(event: MouseEvent) {
  if (document.activeElement?.matches('.manuscript-field')) event.preventDefault();
}

export function WritingSoundControls({ studio = false }: { studio?: boolean }) {
  const controller = useAudioController();
  const scope = useContext(AudioScope);
  const read = () => controller.settings(scope);
  const settings = useSyncExternalStore(controller.subscribe, read);

  return <section className="writing-sound" aria-label="Writing Sound">
    <strong>Writing Sound</strong>
    <label className="writing-sound-toggle">
      <input type="checkbox" checked={settings.enabled}
        onChange={event => controller.set(scope, { ...settings, enabled: event.currentTarget.checked })} />
      <span>Play while writing</span>
    </label>
    {studio ? <label className="writing-sound-preset">
      <span>Acoustic personality</span>
      <select value={settings.personality} onChange={event => {
        const personality = personalities.find(({ id }) => id === event.currentTarget.value);
        if (personality) controller.set(scope, { ...settings, personality: personality.id });
      }}>
        {personalities.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
      </select>
    </label> : <div className="voices" role="group" aria-label="Sound" onMouseDown={keepInsertion}>
      {personalities.map(({ id, name, note }) => <button type="button" className="voice" key={id} aria-pressed={settings.personality === id}
        onClick={() => {
          controller.set(scope, { ...settings, personality: id });
          void controller.preview(scope, ['character', 'character', 'space', 'character'], 170);
        }}><span>{name}</span><small>{note}</small></button>)}
    </div>}
    <label className="writing-sound-volume">
      <span>Volume</span>
      <input type="range" min="0" max="100" value={settings.volume} aria-valuetext={settings.volume + '%'}
        style={{ '--filled': settings.volume + '%' } as CSSProperties}
        onChange={event => controller.set(scope, { ...settings, volume: event.currentTarget.valueAsNumber })} />
      <span aria-hidden="true">{settings.volume}%</span>
    </label>
    <label className="writing-sound-toggle" data-option="pace" onMouseDown={keepInsertion}>
      <input type="checkbox" checked={settings.pace}
        onChange={event => controller.set(scope, { ...settings, pace: event.currentTarget.checked })} />
      <span>Follow my pace<small>Softer and deeper as you write faster</small></span>
    </label>
    <div className="writing-sound-actions">
      {studio ? soundActions.map(action => <button className="review-link"
        type="button" key={action} disabled={!settings.volume} onClick={() => void controller.preview(scope, [action])}>
        {action[0]!.toUpperCase() + action.slice(1)}
      </button>) : <button type="button" className="review-link" disabled={!settings.volume} onMouseDown={keepInsertion}
        onClick={() => void controller.preview(scope, sentence, gathering)}>Hear a sentence</button>}
      {studio && <>
        <button type="button" className="review-link" disabled={!settings.volume}
          onClick={() => void controller.preview(scope, comparison, 170)}>Slow sample</button>
        <button type="button" className="review-link" disabled={!settings.volume}
          onClick={() => void controller.preview(scope, comparison, 60)}>Rapid sample</button>
      </>}
      <button type="button" className="review-link" data-quiet onClick={() => controller.set(scope, defaultSound)}>Reset sound</button>
    </div>
  </section>;
}
