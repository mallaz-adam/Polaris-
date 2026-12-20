import { useEffect, useRef, type CSSProperties, type RefObject } from 'react';
import { readCaretGeometry } from './caretGeometry';
import { useEmber } from './EmberSettings';
import { uncertain } from './LiveEmber';
import { findWritingScrollport } from './writingViewport';
import './carriage.css';

const travel = 30; // Letter to letter: the carriage settles in about a seventh of a second
const sweep = 17; // Back to the start of a line
const overhang = 22; // How far the rail reaches past the column
const revealing = 200; // The browser may scroll to the caret just after an edit

/** One step of a critically damped glide: it settles without overshooting. */
function ease(value: number, speed: number, target: number, stiffness: number, elapsed: number) {
  const offset = value - target;
  const change = (speed + stiffness * offset) * elapsed;
  const fade = Math.exp(-stiffness * elapsed);
  return [target + (offset + change) * fade, (speed - stiffness * change) * fade] as const;
}

type Props = { root: RefObject<HTMLElement | null>; composing: RefObject<boolean> };

/**
 * Optional typewriter cursor. The Amber Ember keeps marking the exact place; this is the machine beneath it.
 * It lives in the window, not on the page, so with Typewriter Flow the rail rests while the paper rises.
 * Decoration only: it sits behind the words and never touches the text, the selection or the layout.
 */
export function TypewriterCarriage({ root, composing }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const { native, carriage, light } = useEmber();
  const enabled = carriage && !native;

  useEffect(() => {
    const article = root.current;
    const stage = host.current?.firstElementChild as HTMLElement | null | undefined;
    const port = article && findWritingScrollport(article);
    const toolbar = port?.querySelector<HTMLElement>('.room-toolbar');
    if (!enabled || !article || !stage || !port || !toolbar) return;
    const rail = stage.querySelector<HTMLElement>('.carriage-rail')!;
    const slide = stage.querySelector<HTMLElement>('.carriage-slide')!;
    const guide = stage.querySelector<SVGElement>('.carriage-guide')!;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let reading = 0;
    let returning = 0;
    let last = 0;
    let typed = -Infinity;
    let rested = NaN; // Where Typewriter Flow last settled. Its final scroll event arrives after the glide has ended
    let jump = true; // The next reading places the carriage at once
    let line = 0; // The line's lower edge on the page
    let target = 0;
    let stiffness = travel;
    let [x, y, vx, vy] = [0, 0, 0, 0];

    const hide = () => {
      delete stage.dataset.shown;
      cancelAnimationFrame(frame);
      frame = 0;
      jump = true;
    };
    // Where the line will be once Typewriter Flow has finished moving the page.
    const rest = () => line - Number(port.dataset.flowing ?? port.scrollTop);
    const draw = () => {
      slide.style.transform = `translate3d(${x}px,${y}px,0)`;
      rail.style.transform = `translate3d(0,${y}px,0)`;
    };
    const glide = (now: number) => {
      const elapsed = Math.min(.034, Math.max(0, (now - last) / 1000));
      last = now;
      [x, vx] = ease(x, vx, target, stiffness, elapsed);
      [y, vy] = ease(y, vy, rest(), sweep, elapsed);
      const settled = Math.abs(x - target) < .1 && Math.abs(y - rest()) < .1 && Math.abs(vx) + Math.abs(vy) < 4;
      if (settled) [x, y, vx, vy] = [target, rest(), 0, 0];
      draw();
      frame = settled && port.dataset.flowing === undefined ? 0 : requestAnimationFrame(glide);
    };

    const read = () => {
      const editor = document.activeElement;
      const selection = document.getSelection();
      if (composing.current) return; // Wait in place for unfinished input-method text
      if (!(editor instanceof HTMLElement) || !article.contains(editor) || !selection?.isCollapsed ||
          !document.hasFocus() || document.hidden) return hide();
      const field = editor.dataset.manuscriptField;
      if (field !== 'title' && field !== 'body') return hide();
      const geometry = readCaretGeometry(editor, field, port, false, false);
      if (!geometry.viewport) return hide();
      const { caret, line: bounds } = geometry.viewport;
      // Where the browser itself is unsure of the place, the standard caret is shown alone.
      if (geometry.source === 'range' && uncertain(selection, caret.x, caret.y + caret.height / 2)) return hide();
      const origin = stage.getBoundingClientRect();
      const next = bounds.bottom + port.scrollTop - origin.top;
      const turned = Math.abs(next - line) > 2;
      line = next;
      target = caret.x - origin.left;
      if (rest() < 0 || rest() > origin.height) return hide();
      // Lines below the caret stay easy to read.
      stage.toggleAttribute('data-amid', editor.getBoundingClientRect().bottom - bounds.bottom > bounds.height / 2 || field === 'title');
      rail.style.insetInlineStart = `${bounds.left - origin.left - overhang}px`;
      rail.style.inlineSize = `${bounds.right - bounds.left + overhang * 2}px`;
      if (turned) stiffness = sweep;
      else if (Math.abs(target - x) < 90) stiffness = travel;
      if (jump || reduced.matches) {
        [x, y, vx, vy] = [target, rest(), 0, 0];
        draw();
        jump = false;
      }
      stage.dataset.shown = '';
      if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(glide);
      }
    };
    // Typewriter Flow decides in the first frame after an edit, so the carriage reads the page in the second.
    const schedule = () => {
      cancelAnimationFrame(reading);
      reading = requestAnimationFrame(() => { reading = requestAnimationFrame(read); });
    };

    const abort = new AbortController();
    const options = { signal: abort.signal, passive: true };
    article.addEventListener('input', (event) => {
      typed = performance.now();
      schedule();
      if (!reduced.matches && event instanceof InputEvent && event.inputType === 'insertText') {
        guide.animate([{ transform: 'translateY(-1.6px)' }, { transform: 'none' }], { duration: 110, easing: 'ease-out' });
      }
    }, options);
    article.addEventListener('keydown', () => { typed = performance.now(); }, options);
    for (const event of ['focusin', 'focusout', 'compositionend']) article.addEventListener(event, schedule, options);
    document.addEventListener('selectionchange', schedule, options);
    document.addEventListener('visibilitychange', schedule, options);
    document.fonts.addEventListener('loadingdone', schedule, options);
    window.addEventListener('focus', schedule, options);
    window.addEventListener('blur', hide, options);
    port.addEventListener('scroll', () => {
      if (port.dataset.flowing !== undefined) rested = Number(port.dataset.flowing);
      if (port.dataset.flowing !== undefined || Math.abs(port.scrollTop - rested) < 1.5 || performance.now() - typed < revealing) return schedule();
      // Scrolling by hand: step aside, then return to the line once the page is still.
      hide();
      window.clearTimeout(returning);
      returning = window.setTimeout(schedule, 160);
    }, options);
    const fit = () => {
      host.current!.style.insetBlockStart = `${toolbar.offsetHeight}px`;
      stage.style.blockSize = `${port.clientHeight - toolbar.offsetHeight}px`;
      jump = true;
      schedule();
    };
    const resize = new ResizeObserver(fit);
    resize.observe(port);
    resize.observe(toolbar);
    const changes = new MutationObserver(() => { jump = true; schedule(); });
    changes.observe(article.parentElement!, { attributes: true, attributeFilter: ['data-typography', 'style'] });
    fit();
    return () => {
      abort.abort();
      resize.disconnect();
      changes.disconnect();
      window.clearTimeout(returning);
      cancelAnimationFrame(reading);
      hide();
    };
  }, [root, composing, enabled]);

  if (!enabled) return null;
  return <div className="carriage" ref={host} aria-hidden="true" style={{ '--lamp': light / 100 } as CSSProperties}>
    <div className="carriage-stage">
      <div className="carriage-rail" />
      <div className="carriage-slide">
        <div className="carriage-light" />
        <svg viewBox="-32 -8 64 24" width="76" height="28.5">
          {/* The type guide holds the Ember; the slide, its two rollers and a small North Star ride the rail. */}
          <path className="carriage-guide" d="M-8.5 4.5-6 -4.5M8.5 4.5 6 -4.5" />
          <path className="carriage-arms" d="M-28 8.5h56" />
          <circle className="carriage-roller" cx="-24.5" cy="8.5" r="2.6" /><circle className="carriage-roller" cx="24.5" cy="8.5" r="2.6" />
          <path className="carriage-body" d="M-17 4h34l2.5 2.5v4L17 13h-34l-2.5-2.5v-4Z" />
          <path className="carriage-engraving" d="M-14.5 6.2h8M-14.5 8.5h6.5M-14.5 10.8h8M14.5 6.2h-8M14.5 8.5H8M14.5 10.8h-8" />
          <path className="carriage-star" d="M0 4.4.9 7.6 4.6 8.5.9 9.4 0 12.6-.9 9.4-4.6 8.5-.9 7.6Z" />
        </svg>
      </div>
    </div>
  </div>;
}
