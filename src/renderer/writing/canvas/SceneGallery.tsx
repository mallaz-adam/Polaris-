import type { CanvasPreference } from '../../library/preferences';
import type { SceneMode } from './PaintedScene';
import { hasPaintings, preview } from './pictures';
import './scene-gallery.css';

export const titles = {
  autumn: 'Autumn Reverie', valley: 'Valley of Water', winter: 'Silent Winter', night: 'Eternal Night', city: 'The Forgotten City',
} as const satisfies Record<CanvasPreference['scene'], string>;
export type SceneName = keyof typeof titles;
export const names = Object.keys(titles) as SceneName[];

export type CanvasSettings = { scene: SceneName; mode: SceneMode; intensity: number; paused: boolean; releases: number };
export const initialCanvas: CanvasSettings = { scene: 'autumn', mode: 'off', intensity: 100, paused: false, releases: 0 };
export type CanvasChoice = { value: CanvasPreference; change: (value: CanvasPreference) => void };

/** Every scene as a small picture. One click puts it around the page. */
export function SceneCards({ value, change }: CanvasChoice) {
  return <div className="scene-cards" role="group" aria-label="Scene" onMouseDown={(event) => event.preventDefault()}>
    <button type="button" aria-pressed={value.mode === 'off'} onClick={() => change({ ...value, mode: 'off' })}>
      <span className="scene-plain" aria-hidden="true" />Plain page
    </button>
    {names.map((name) => <button type="button" key={name} aria-pressed={value.mode !== 'off' && value.scene === name}
      onClick={() => change({ scene: name, mode: value.mode === 'off' ? 'living' : value.mode })}>
      <img src={preview(name)} alt="" draggable={false} />{titles[name]}
    </button>)}
  </div>;
}

/** The choice of scene in Appearance, for everyday writing. */
export function PaintingOptions({ value, change }: CanvasChoice) {
  if (!hasPaintings) return null;
  return <div className="painting-options">
    <SceneCards value={value} change={change} />
    <label className="room-spelling-toggle" onMouseDown={(event) => event.preventDefault()}>
      <input type="checkbox" checked={value.mode !== 'still'} disabled={value.mode === 'off'}
        onChange={(event) => change({ ...value, mode: event.currentTarget.checked ? 'living' : 'still' })} />
      <span>Let the scene move<small>It answers your pointer, and rests while you write</small></span>
    </label>
  </div>;
}
