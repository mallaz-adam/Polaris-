import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import ceremonialArtwork from '../identity/symbols/engraving/original-ceremonial.svg?raw';
import { animateEntrance, useReducedMotion } from './playback';
import { drawTrails } from './trails';
import './entrance.css';

export type OpeningRun = { duration: number };

export function EntranceExperience({ run, children, backdrop, review = false }: {
  run?: OpeningRun;
  children: ReactNode;
  backdrop?: ReactNode; // Waits behind the page until the entrance has finished
  review?: boolean;
}) {
  const [completed, setCompleted] = useState<OpeningRun>();
  const reduced = useReducedMotion();
  const playing = Boolean(run && completed !== run && !reduced);
  const overlayRef = useRef<HTMLDivElement>(null);
  const arrivalRef = useRef<HTMLDivElement>(null);
  const skyRef = useRef<HTMLCanvasElement>(null);

  useLayoutEffect(() => {
    if (!run) return;
    if (reduced) {
      setCompleted(run);
      return;
    }

    const overlay = overlayRef.current;
    const arrival = arrivalRef.current;
    if (!playing || !overlay || !arrival) return;

    let active = true;
    let animations: Animation[] = [];
    let frame = 0;
    let deadline = window.setTimeout(finish, 650);

    function finish() {
      if (active) setCompleted(run);
    }

    function skipOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        finish();
      }
    }

    function finishWhenHidden() {
      if (document.hidden) finish();
    }

    window.addEventListener('keydown', skipOnEscape);
    document.addEventListener('visibilitychange', finishWhenHidden);

    void document.fonts.load('470 48px "Cormorant Garamond"', 'POLARIS').then((faces) => {
      if (!active) return;
      window.clearTimeout(deadline);
      if (!faces.length) {
        finish();
        return;
      }

      animations = animateEntrance(overlay, arrival, run.duration);
      deadline = window.setTimeout(finish, run.duration + 160);
      // The sky follows the same clock as everything else in the opening.
      const clock = animations[0];
      const paper = arrival.querySelector('[data-atmosphere="parchment"]') !== null;
      const turn = () => {
        if (!active || !clock || !skyRef.current) return;
        drawTrails(skyRef.current, Number(clock.currentTime ?? 0) / run.duration, paper);
        frame = requestAnimationFrame(turn);
      };
      turn();
      void Promise.all(animations.map((animation) => animation.finished)).then(finish, finish);
    }).catch(finish);

    return () => {
      active = false;
      window.clearTimeout(deadline);
      window.removeEventListener('keydown', skipOnEscape);
      document.removeEventListener('visibilitychange', finishWhenHidden);
      cancelAnimationFrame(frame);
      animations.forEach((animation) => animation.cancel());
    };
  }, [playing, reduced, run]);

  return (
    <div className="entrance-experience" data-playing={playing} data-review={review || undefined}>
      {!playing && backdrop}
      <div className="arrival-layer" data-writing-scrollport ref={arrivalRef} inert={playing}>{children}</div>
      {playing && (
        <div className="entrance-overlay" ref={overlayRef}>
          <canvas className="entrance-sky" ref={skyRef} aria-hidden="true" />
          <div className="entrance-light" aria-hidden="true" />
          <div className="entrance-plate" aria-hidden="true">
            {/* The local, bundled SVG is embedded intact so its named layers can be animated. */}
            <div className="engraving-camera" dangerouslySetInnerHTML={{ __html: ceremonialArtwork }} />
            <div className="entrance-title">
              <span className="wordmark" data-treatment="celestial" data-refined="true">
                {[...'POLARIS'].map((letter, index) => <span className="entrance-letter" key={index}>{letter}</span>)}
              </span>
              <span className="entrance-rail"><span className="entrance-spark" /></span>
            </div>
          </div>
          <button className="entrance-skip" type="button" onClick={() => setCompleted(run)}>
            <span>Skip entrance</span>
          </button>
        </div>
      )}
    </div>
  );
}
