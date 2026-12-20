import { useEffect, useRef, type RefObject } from 'react';
import { readCaretGeometry } from './caretGeometry';
import { useEmber } from './EmberSettings';
import { findWritingScrollport } from './writingViewport';
import './room-light.css';

/**
 * The air around the page: a pool of light that warms while words arrive, and a veil that lets earlier lines rest.
 * Both withdraw when the writer pauses. Decoration only: they never take a click and never move a word.
 */
export function RoomLight({ room }: { room: RefObject<HTMLElement | null> }) {
  const veil = useRef<HTMLDivElement>(null);
  const { focus } = useEmber();

  useEffect(() => {
    const element = room.current;
    const shade = veil.current;
    const port = element && findWritingScrollport(element);
    if (!focus || !element || !shade || !port) return;
    let frame = 0;
    const place = () => {
      frame = 0;
      const editor = document.activeElement;
      if (!(editor instanceof HTMLElement) || editor.dataset.manuscriptField !== 'body' || !element.contains(editor)) {
        delete shade.dataset.ready;
        return;
      }
      const line = readCaretGeometry(editor, 'body', port, false, false).viewport?.line;
      if (!line) return;
      // Where the line will be once Typewriter Flow has finished moving the page.
      const travel = Number(port.dataset.flowing ?? port.scrollTop) - port.scrollTop;
      shade.style.transform = `translate3d(-50%,${line.top - line.height * .4 - travel - port.getBoundingClientRect().top}px,0)`;
      shade.dataset.ready = '';
    };
    // Typewriter Flow decides in the first frame after an edit.
    const schedule = () => { frame ||= requestAnimationFrame(() => { frame = requestAnimationFrame(place); }); };
    const withdraw = () => { delete shade.dataset.ready; };
    const abort = new AbortController();
    const options = { signal: abort.signal, passive: true };
    element.addEventListener('input', schedule, options);
    for (const event of ['wheel', 'pointerdown'] as const) port.addEventListener(event, withdraw, options);
    return () => { abort.abort(); cancelAnimationFrame(frame); withdraw(); };
  }, [room, focus]);

  return <>
    <div className="room-light" aria-hidden="true"><div /></div>
    {focus && <div className="room-veil" aria-hidden="true"><div ref={veil} /></div>}
  </>;
}
