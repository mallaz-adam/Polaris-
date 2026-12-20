import { useEffect, type RefObject } from 'react';
import { readCaretGeometry } from './caretGeometry';
import { findWritingScrollport, readWritingViewport } from './writingViewport';

const focus = .46; // Where the active line rests, as a share of the space below the toolbar
const above = 1.6; // Lines the writer may drift upward, or down, before the page follows
const below = .6;
const reading = [.14, .8] as const; // The arrow keys may travel this far before the page follows
const stiffness = 11; // A glide settles in about half a second and never overshoots
const settling = 150; // The browser may bring a distant caret into view just after an edit

/**
 * Optional Typewriter Flow: keeps the line being written near the middle of the window.
 * It only ever scrolls. It never touches the text, the selection or the layout, and any scrolling by hand wins.
 */
export function useTypewriterFlow(root: RefObject<HTMLElement | null>, composing: RefObject<boolean>, enabled: boolean) {
  useEffect(() => {
    const article = root.current;
    const port = article && findWritingScrollport(article);
    const toolbar = port?.querySelector('.room-toolbar');
    if (!enabled || !article || !port || !toolbar) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let following = false; // True from an edit until the writer scrolls or clicks elsewhere
    let navigating = false;
    let request = 0;
    let frame = 0;
    let target = 0;
    let position = 0;
    let speed = 0;
    let placed = 0;
    let last = 0;
    let edited = -Infinity;

    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      speed = 0;
      delete port.dataset.flowing;
    };
    const release = () => { following = navigating = false; stop(); };
    const place = (top: number) => {
      port.scrollTop = top;
      placed = port.scrollTop; // The browser rounds to whole device pixels
    };

    const glide = (now: number) => {
      const moved = port.scrollTop - placed;
      if (Math.abs(moved) > 1.5) {
        // Something else scrolled. Accept the browser revealing the caret, and give way to the writer.
        if (now - edited > settling) return release();
        position += moved;
      }
      const elapsed = Math.min(.034, Math.max(0, (now - last) / 1000));
      last = now;
      const offset = position - target;
      const change = (speed + stiffness * offset) * elapsed;
      const fade = Math.exp(-stiffness * elapsed);
      position = target + (offset + change) * fade;
      speed = (speed - stiffness * change) * fade;
      if (Math.abs(position - target) < .4 && Math.abs(speed) < 6) {
        place(target);
        return stop();
      }
      place(position);
      frame = requestAnimationFrame(glide);
    };

    const follow = (immediate: boolean) => {
      const editor = document.activeElement;
      const selection = document.getSelection();
      if (!(editor instanceof HTMLElement) || !article.contains(editor) || !selection?.isCollapsed || composing.current) return;
      const field = editor.dataset.manuscriptField;
      if (field !== 'title' && field !== 'body') return;
      const line = readCaretGeometry(editor, field, port, false, false).viewport?.line;
      if (!line) return;
      const top = toolbar.getBoundingClientRect().bottom;
      const space = readWritingViewport(port).bottom - top;
      const now = port.scrollTop;
      // Judge the line by where it will be once the page has settled, so quick typing never restarts a glide.
      const center = (line.top + line.bottom) / 2 + now - (frame ? target : now) - top;
      let rest = space * focus;
      if (navigating) {
        const [first, final] = [space * reading[0], space * reading[1]];
        if (center >= first && center <= final) return;
        rest = center < first ? first : final;
      } else if (center > rest - above * line.height && center < rest + below * line.height) return;
      const next = Math.max(0, Math.min(port.scrollHeight - port.clientHeight, (frame ? target : now) + center - rest));
      if (Math.abs(next - (frame ? target : now)) < 1) return;
      target = next;
      if (frame) port.dataset.flowing = String(target); // The typewriter reads where the page will rest
      if (immediate || reduced.matches) {
        stop();
        return place(next);
      }
      if (frame) return;
      position = placed = now;
      last = performance.now();
      port.dataset.flowing = String(target);
      frame = requestAnimationFrame(glide);
    };
    const schedule = (immediate = false) => {
      cancelAnimationFrame(request);
      request = requestAnimationFrame(() => { request = 0; follow(immediate); });
    };

    const abort = new AbortController();
    const options = { signal: abort.signal, passive: true };
    const edit = () => {
      edited = performance.now();
      following = true;
      navigating = false;
      schedule();
    };
    article.addEventListener('input', edit, options);
    article.addEventListener('compositionend', edit, options);
    article.addEventListener('keydown', (event) => {
      if (event.isComposing || event.shiftKey || event.altKey) return;
      if (!/^(Arrow|Page|Home$|End$)/.test(event.key)) return;
      edited = performance.now();
      following = navigating = true;
      schedule();
    }, options);
    for (const event of ['wheel', 'touchstart', 'pointerdown'] as const) port.addEventListener(event, release, options);
    let known = port.clientHeight + port.clientWidth * 1e5;
    const resize = new ResizeObserver(() => {
      const size = port.clientHeight + port.clientWidth * 1e5;
      if (size === known) return;
      known = size;
      // The words have already reflowed. Return to the same line at once instead of sliding after it.
      if (following) { stop(); follow(true); }
    });
    resize.observe(port);
    return () => {
      abort.abort();
      resize.disconnect();
      cancelAnimationFrame(request);
      stop();
    };
  }, [root, composing, enabled]);
}
