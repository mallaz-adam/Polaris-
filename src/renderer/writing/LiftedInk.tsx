import { useEffect, useRef, type RefObject } from 'react';

const lifting = 210;
const most = 14; // Letters in the air at once, however quickly they are taken back
const joined = /[\u0300-\u036f\u0590-\u08ff\u0900-\u0dff\ufb1d-\ufdff\ufe70-\ufeff\n]/u; // Their shape depends on their neighbors

/**
 * A deleted word lifts off the page instead of vanishing. The text itself is already gone:
 * this is only its trace, drawn where it stood, and nothing waits for it.
 */
export function LiftedInk({ root, composing }: { root: RefObject<HTMLElement | null>; composing: RefObject<boolean> }) {
  const host = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const article = root.current;
    const layer = host.current;
    if (!article || !layer) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const forced = matchMedia('(forced-colors: active)');
    const abort = new AbortController();

    article.addEventListener('beforeinput', (event) => {
      if (!event.inputType.startsWith('delete') || composing.current || event.isComposing || reduced.matches || forced.matches) return;
      const gone = event.getTargetRanges()[0];
      const field = (event.target as Element).closest<HTMLElement>('.manuscript-field');
      if (!gone || !field || gone.collapsed || gone.startContainer !== gone.endContainer || !(gone.startContainer instanceof Text)) return;
      const words = gone.startContainer.data.slice(gone.startOffset, gone.endOffset);
      if (!words.trim() || words.length > 60 || joined.test(words)) return;
      const range = document.createRange();
      range.setStart(gone.startContainer, gone.startOffset);
      range.setEnd(gone.endContainer, gone.endOffset);
      const rects = range.getClientRects();
      if (rects.length !== 1) return;
      const place = rects[0]!;
      const origin = article.getBoundingClientRect();
      const { font, letterSpacing, color } = getComputedStyle(field);
      const trace = document.createElement('span');
      trace.textContent = words;
      Object.assign(trace.style, {
        left: `${place.x - origin.x}px`, top: `${place.y - origin.y}px`, font, letterSpacing, color, lineHeight: `${place.height}px`,
      });
      if (layer.childElementCount >= most) layer.firstElementChild!.remove();
      layer.append(trace);
      const rise = trace.animate([
        { opacity: .62, transform: 'none', filter: 'blur(0)' },
        { opacity: 0, transform: 'translateY(-4px)', filter: 'blur(1.6px)' },
      ], { duration: lifting, easing: 'cubic-bezier(.25,.6,.4,1)' });
      rise.finished.then(() => trace.remove(), () => trace.remove());
    }, { signal: abort.signal });
    return () => { abort.abort(); layer.replaceChildren(); };
  }, [root, composing]);

  return <span className="lifted-ink" ref={host} aria-hidden="true" />;
}
