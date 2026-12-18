import { useEffect, useRef } from 'react';
import { MapleScene, type SceneMode } from './MapleScene';
import './living-canvas.css';

export type CanvasSettings = { mode: SceneMode; intensity: number; paused: boolean; releases: number };
export const initialCanvas: CanvasSettings = { mode: 'off', intensity: 100, paused: false, releases: 0 };

/** Decoration only: no pointer events, no focus and nothing for a screen reader. */
export function LivingCanvas({ settings, sample }: { settings: CanvasSettings; sample: string }) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<MapleScene | null>(null);
  const { mode, intensity, paused, releases } = settings;

  useEffect(() => {
    const element = host.current!;
    const created = scene.current = new MapleScene(element);
    Object.assign(element, { scene: created }); // Read by the review checks
    return () => { created.destroy(); scene.current = null; };
  }, []);

  useEffect(() => {
    const port = host.current!.parentElement!.querySelector<HTMLElement>('[data-writing-scrollport]')!;
    scene.current?.attach(port.querySelector<HTMLElement>('.writing-room')!, port);
  }, [sample]);

  useEffect(() => scene.current?.set(mode, intensity / 100, paused), [mode, intensity, paused]);
  useEffect(() => { if (releases) scene.current?.release(); }, [releases]);

  return <div className="living-canvas" ref={host} aria-hidden="true" />;
}

const modes = ['off', 'still', 'living'] as const;

export function CanvasControls({ settings, change }: { settings: CanvasSettings; change: (value: CanvasSettings) => void }) {
  const { mode, intensity, paused, releases } = settings;
  return <div className="writing-review-tools canvas-controls">
    <div className="segmented" role="group" aria-label="Living Canvas" onMouseDown={(event) => event.preventDefault()}>
      {modes.map((option) => <button type="button" key={option} aria-pressed={mode === option}
        onClick={() => change({ ...settings, mode: option })}>{option[0]!.toUpperCase() + option.slice(1)}</button>)}
    </div>
    <label>Intensity
      <input type="range" min="40" max="100" step="5" value={intensity} disabled={mode === 'off'}
        onChange={(event) => change({ ...settings, intensity: event.currentTarget.valueAsNumber })} />
      {intensity}%
    </label>
    <button type="button" className="review-link" aria-pressed={paused} disabled={mode !== 'living'}
      onMouseDown={(event) => event.preventDefault()} onClick={() => change({ ...settings, paused: !paused })}>Pause motion</button>
    <button type="button" className="review-link" disabled={mode !== 'living' || paused}
      onMouseDown={(event) => event.preventDefault()} onClick={() => change({ ...settings, releases: releases + 1 })}>Release a leaf</button>
    <span>For Parchment and Midnight</span>
  </div>;
}
