import { useEffect, useRef } from 'react';
import { CityScene } from './CityScene';
import { MapleScene } from './MapleScene';
import { NightScene } from './NightScene';
import { canvasModes as modes } from '../../library/preferences';
import { initialCanvas, names, titles, type CanvasSettings, type SceneName } from './SceneGallery';
import { ValleyScene } from './ValleyScene';
import { WinterScene } from './WinterScene';
import './living-canvas.css';

const scenes = { autumn: MapleScene, valley: ValleyScene, winter: WinterScene, night: NightScene, city: CityScene } as const satisfies Record<SceneName, unknown>;
type Scene = InstanceType<typeof scenes[SceneName]>;

/** Every scene keeps its own place, so one can withdraw while another arrives. An unchosen scene holds nothing. */
export function LivingCanvas({ settings: chosen, sample }: { settings: Partial<CanvasSettings>; sample: string }) {
  const settings = { ...initialCanvas, ...chosen };
  return names.map((name) => <Painting key={name} name={name} sample={sample}
    settings={name === settings.scene ? settings : { ...settings, mode: 'off' }} />);
}

function follow(host: HTMLElement, scene: Scene) {
  const port = host.parentElement!.querySelector<HTMLElement>('[data-writing-scrollport]')!;
  scene.attach(port.querySelector<HTMLElement>('.writing-room')!, port);
}

/** Decoration only: no pointer events, no focus and nothing for a screen reader. */
function Painting({ name, settings, sample }: { name: SceneName; settings: CanvasSettings; sample: string }) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<Scene | null>(null);
  const { mode, intensity, paused, releases } = settings;

  useEffect(() => {
    const element = host.current!;
    // Nothing exists for a scene until it is first chosen.
    if (mode !== 'off' && !scene.current) {
      const created = scene.current = new scenes[name](element);
      Object.assign(element, { scene: created }); // Read by the review checks
      follow(element, created);
    }
    scene.current?.set(mode, intensity / 100, paused);
  }, [name, mode, intensity, paused]);
  useEffect(() => { if (scene.current) follow(host.current!, scene.current); }, [sample]);
  useEffect(() => { if (releases) scene.current?.release(); }, [releases]);
  useEffect(() => () => { scene.current?.destroy(); scene.current = null; }, [name]);

  return <div className="living-canvas" data-scene={name} ref={host} aria-hidden="true" />;
}

export function CanvasControls({ settings, change }: { settings: CanvasSettings; change: (part: Partial<CanvasSettings>) => void }) {
  const { scene, mode, intensity, paused, releases } = settings;
  return <div className="writing-review-tools canvas-controls">
    <div className="segmented" role="group" aria-label="Painting" onMouseDown={(event) => event.preventDefault()}>
      {names.map((name) => <button type="button" key={name} aria-pressed={scene === name}
        onClick={() => change({ scene: name })}>{titles[name]}</button>)}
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
