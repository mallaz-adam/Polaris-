import { useEffect, useRef } from 'react';
import { CityScene } from './CityScene';
import { MapleScene } from './MapleScene';
import { NightScene } from './NightScene';
import { canvasModes as modes, type CanvasPreference, type paintings } from '../../library/preferences';
import { hasPaintings, type SceneMode } from './PaintedScene';
import { ValleyScene } from './ValleyScene';
import { WinterScene } from './WinterScene';
import './living-canvas.css';

const scenes = {
  autumn: { title: 'Autumn Reverie', Scene: MapleScene },
  valley: { title: 'Valley of Water', Scene: ValleyScene },
  winter: { title: 'Silent Winter', Scene: WinterScene },
  night: { title: 'Eternal Night', Scene: NightScene },
  city: { title: 'The Forgotten City', Scene: CityScene },
} as const satisfies Record<typeof paintings[number], unknown>;
type SceneName = keyof typeof scenes;
const names = Object.keys(scenes) as SceneName[];

export type CanvasSettings = { scene: SceneName; mode: SceneMode; intensity: number; paused: boolean; releases: number };
export const initialCanvas: CanvasSettings = { scene: 'autumn', mode: 'off', intensity: 100, paused: false, releases: 0 };

/** Every scene keeps its own place, so one can withdraw while another arrives. An unchosen scene holds nothing. */
export function LivingCanvas({ settings, sample }: { settings: CanvasSettings; sample: string }) {
  return names.map((name) => <Painting key={name} name={name} sample={sample}
    settings={name === settings.scene ? settings : { ...settings, mode: 'off' }} />);
}

/** Decoration only: no pointer events, no focus and nothing for a screen reader. */
function Painting({ name, settings, sample }: { name: SceneName; settings: CanvasSettings; sample: string }) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<InstanceType<typeof scenes[SceneName]['Scene']> | null>(null);
  const { mode, intensity, paused, releases } = settings;

  useEffect(() => {
    const element = host.current!;
    const created = scene.current = new scenes[name].Scene(element);
    Object.assign(element, { scene: created }); // Read by the review checks
    return () => { created.destroy(); scene.current = null; };
  }, [name]);

  useEffect(() => {
    const port = host.current!.parentElement!.querySelector<HTMLElement>('[data-writing-scrollport]')!;
    scene.current?.attach(port.querySelector<HTMLElement>('.writing-room')!, port);
  }, [sample]);

  useEffect(() => scene.current?.set(mode, intensity / 100, paused), [mode, intensity, paused]);
  useEffect(() => { if (releases) scene.current?.release(); }, [releases]);

  return <div className="living-canvas" data-scene={name} ref={host} aria-hidden="true" />;
}

export type CanvasChoice = { value: CanvasPreference; change: (value: CanvasPreference) => void };

/** The choice of painting in Appearance, for everyday writing. */
export function PaintingOptions({ value, change }: CanvasChoice) {
  if (!hasPaintings) return null;
  return <div className="painting-options" onMouseDown={(event) => event.preventDefault()}>
    <div role="group" aria-label="Painting">
      <button type="button" aria-pressed={value.mode === 'off'} onClick={() => change({ ...value, mode: 'off' })}>No painting</button>
      {names.map((name) => <button type="button" key={name} aria-pressed={value.mode !== 'off' && value.scene === name}
        onClick={() => change({ scene: name, mode: value.mode === 'off' ? 'living' : value.mode })}>{scenes[name].title}</button>)}
    </div>
    <label className="room-spelling-toggle">
      <input type="checkbox" checked={value.mode !== 'still'} disabled={value.mode === 'off'}
        onChange={(event) => change({ ...value, mode: event.currentTarget.checked ? 'living' : 'still' })} />
      <span>Let the painting move</span>
    </label>
    <small>Paintings appear in Midnight and Parchment when the window has room beside the page.</small>
  </div>;
}

export function CanvasControls({ settings, change }: { settings: CanvasSettings; change: (part: Partial<CanvasSettings>) => void }) {
  const { scene, mode, intensity, paused, releases } = settings;
  return <div className="writing-review-tools canvas-controls">
    <div className="segmented" role="group" aria-label="Painting" onMouseDown={(event) => event.preventDefault()}>
      {names.map((name) => <button type="button" key={name} aria-pressed={scene === name}
        onClick={() => change({ scene: name })}>{scenes[name].title}</button>)}
    </div>
    <div className="segmented" role="group" aria-label="Living Canvas" onMouseDown={(event) => event.preventDefault()}>
      {modes.map((option) => <button type="button" key={option} aria-pressed={mode === option}
        onClick={() => change({ mode: option })}>{option[0]!.toUpperCase() + option.slice(1)}</button>)}
    </div>
    <label>Intensity
      <input type="range" min="40" max="100" step="5" value={intensity} disabled={mode === 'off'}
        onChange={(event) => change({ intensity: event.currentTarget.valueAsNumber })} />
      {intensity}%
    </label>
    <button type="button" className="review-link" aria-pressed={paused} disabled={mode !== 'living'}
      onMouseDown={(event) => event.preventDefault()} onClick={() => change({ paused: !paused })}>Pause motion</button>
    {/* It stays in place for every painting, so choosing one never moves the manuscript. */}
    <button type="button" className="review-link" disabled={scene !== 'autumn' || mode !== 'living' || paused}
      onMouseDown={(event) => event.preventDefault()} onClick={() => change({ releases: releases + 1 })}>Release a leaf</button>
    <span>For Parchment and Midnight</span>
  </div>;
}
