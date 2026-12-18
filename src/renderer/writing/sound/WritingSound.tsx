import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode, type RefObject } from 'react';
import { defaultSound, personalities, soundActions, WritingAudio, type SoundAction, type SoundScope } from './writingAudio';
import './writing-sound.css';

const AudioController = createContext<WritingAudio | null>(null);
const AudioScope = createContext<SoundScope>('writing');
const comparison: readonly SoundAction[] = [
  'character', 'character', 'space', 'character', 'character', 'deletion', 'character', 'paragraph', 'character',
];

function useAudioController() {
  const controller = useContext(AudioController);
  if (!controller) throw new Error('Writing sound requires its audio provider.');
  return controller;
}

export function WritingSoundProvider({ children }: { children: ReactNode }) {
  const [controller] = useState(() => new WritingAudio());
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
    <label className="writing-sound-preset">
      <span>Acoustic personality</span>
      <select value={settings.personality} onChange={event => {
        const personality = personalities.find(({ id }) => id === event.currentTarget.value);
        if (personality) controller.set(scope, { ...settings, personality: personality.id });
      }}>
        {personalities.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
      </select>
    </label>
    <label className="writing-sound-volume">
      <span>Volume</span>
      <input type="range" min="0" max="100" value={settings.volume} aria-valuetext={settings.volume + '%'}
        onChange={event => controller.set(scope, { ...settings, volume: event.currentTarget.valueAsNumber })} />
      <span aria-hidden="true">{settings.volume}%</span>
    </label>
    <div className="writing-sound-actions">
      {(studio ? soundActions : ['character'] as const).map(action => <button className="review-link"
        type="button" key={action} disabled={!settings.volume} onClick={() => void controller.preview(scope, [action])}>
        {studio ? action[0]!.toUpperCase() + action.slice(1) : 'Preview sample'}
      </button>)}
      {studio && <>
        <button type="button" className="review-link" disabled={!settings.volume}
          onClick={() => void controller.preview(scope, comparison, 170)}>Slow sample</button>
        <button type="button" className="review-link" disabled={!settings.volume}
          onClick={() => void controller.preview(scope, comparison, 60)}>Rapid sample</button>
      </>}
      <button type="button" className="review-link" onClick={() => controller.set(scope, defaultSound)}>Reset sound</button>
    </div>
  </section>;
}
