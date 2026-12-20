import { useEffect, useRef, type CSSProperties, type RefObject } from 'react';
import { readCaretGeometry } from './caretGeometry';
import { useEmber } from './EmberSettings';
import { uncertain } from './LiveEmber';
import { glideStep, machine as cradle, taking } from './glide';
import { findWritingScrollport } from './writingViewport';
import './carriage.css';

const travel = 30; // Letter to letter: the carriage settles in about a seventh of a second
const sweep = 17; // Back to the start of a line
const overhang = 22; // How far the rail reaches past the column
const roller = 3.1; // Radius in pixels, so the rollers turn exactly as far as the carriage travels
const warning = 74; // Pixels before the margin where its stop lights up
const resting = 2600; // After this pause the lamp is turned down
const revealing = 200; // The browser may scroll to the caret just after an edit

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
    const part = (name: string) => stage.querySelector<SVGElement>(`.carriage-${name}`)!;
    const [machine, beam, hammer, lever, flare] = [part('machine'), part('light'), part('hammer'), part('lever'), part('flare')];
    const rollers = stage.querySelectorAll<SVGElement>('.carriage-roller');
    let dimming = 0;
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
    let side = 0; // The stage's left edge in the window
    let removing = false; // The latest edit took something away
    let [x, y, vx, vy] = [0, 0, 0, 0];

    const hide = () => {
      delete stage.dataset.shown;
      cradle.x = undefined;
      cradle.moved?.(undefined, true);
      cancelAnimationFrame(frame);
      frame = 0;
      jump = true;
    };
    // Where the line will be once Typewriter Flow has finished moving the page.
    const rest = () => line - Number(port.dataset.flowing ?? port.scrollTop);
    const draw = () => {
      slide.style.transform = `translate3d(${x}px,${y}px,0)`;
      rail.style.transform = `translate3d(0,${y}px,0)`;
      // The body leans into its travel and the lamp hangs back, both by very little.
      const lean = Math.max(-1, Math.min(1, vx / 1500));
      machine.style.transform = `rotate(${lean * 1.8}deg)`;
      beam.style.transform = `rotate(${lean * -7}deg)`;
      for (const wheel of rollers) wheel.style.transform = `rotate(${x / roller}rad)`;
      cradle.x = side + x;
    };
    const glide = (now: number) => {
      const elapsed = Math.min(.034, Math.max(0, (now - last) / 1000));
      last = now;
      [x, vx] = glideStep(x, vx, target, stiffness, elapsed);
      [y, vy] = glideStep(y, vy, rest(), sweep, elapsed);
      const settled = Math.abs(x - target) < .1 && Math.abs(y - rest()) < .1 && Math.abs(vx) + Math.abs(vy) < 4;
      if (settled) [x, y, vx, vy] = [target, rest(), 0, 0];
      draw();
      cradle.moved?.(cradle.x, settled);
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
      side = origin.left;
      if (rest() < 0 || rest() > origin.height) return hide();
      // Lines below the caret stay easy to read.
      stage.toggleAttribute('data-amid', editor.getBoundingClientRect().bottom - bounds.bottom > bounds.height / 2 || field === 'title');
      rail.style.insetInlineStart = `${bounds.left - origin.left - overhang}px`;
      rail.style.inlineSize = `${bounds.right - bounds.left + overhang * 2}px`;
      // The stop ahead lights up: on the right, or on the left for a page written from right to left.
      const leftward = getComputedStyle(editor).direction === 'rtl';
      const ahead = leftward ? caret.x - bounds.left : bounds.right - caret.x;
      if (field === 'body' && ahead < warning) rail.dataset.near = leftward ? 'left' : 'right';
      else delete rail.dataset.near;
      if (turned && !jump && !reduced.matches) {
        lever.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(38deg)', offset: .3 }, { transform: 'rotate(0)' }], { duration: 420, easing: 'ease-in-out' });
      }
      if (turned) stiffness = sweep;
      else if (removing) stiffness = taking;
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

    let strike: Animation | undefined;
    let spark: Animation | undefined;
    let press: Animation | undefined;
    const wake = () => {
      delete stage.dataset.resting;
      window.clearTimeout(dimming);
      dimming = window.setTimeout(() => { stage.dataset.resting = ''; }, resting);
    };
    wake();

    const abort = new AbortController();
    const options = { signal: abort.signal, passive: true };
    article.addEventListener('input', (event) => {
      typed = performance.now();
      removing = event instanceof InputEvent && event.inputType.startsWith('delete');
      schedule();
      wake();
      if (reduced.matches || !(event instanceof InputEvent)) return;
      if (event.inputType === 'insertText' && event.data?.trim()) {
        // One hammer: a quicker letter restarts it, so it can never fall behind the hand.
        strike?.cancel();
        strike = hammer.animate([
          { transform: 'rotate(0)', easing: 'cubic-bezier(.3,0,.9,.6)' },
          { transform: 'rotate(-44deg)', offset: .3, easing: 'cubic-bezier(.2,.7,.4,1)' },
          { transform: 'rotate(0)' },
        ], { duration: 150 });
        spark?.cancel();
        spark = flare.animate([{ opacity: .85, scale: .7 }, { opacity: 0, scale: 1.25 }], { duration: 240, easing: 'ease-out' });
      } else if (event.inputType === 'insertText' || event.inputType.startsWith('delete')) {
        press?.cancel();
        press = rail.animate([{ translate: '0 0' }, { translate: '0 1.2px', offset: .35 }, { translate: '0 0' }], { duration: 130, easing: 'ease-out' });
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
      window.clearTimeout(dimming);
      cancelAnimationFrame(reading);
      hide();
    };
  }, [root, composing, enabled]);

  if (!enabled) return null;
  return <div className="carriage" ref={host} aria-hidden="true" style={{ '--lamp': light / 100 } as CSSProperties}>
    <div className="carriage-stage">
      <div className="carriage-rail"><span className="carriage-stop" /><span className="carriage-stop" /></div>
      <div className="carriage-slide">
        <div className="carriage-light" />
        <svg viewBox="-32 -8 64 24" width="76" height="28.5">
          <g className="carriage-machine">
            {/* The lamp cradle holds the Ember. The hammer rises to the letter just written; the lever turns the paper. */}
            <circle className="carriage-flare" cx="-5" cy="-2" r="6" />
            <path className="carriage-hammer" d="M-15.5 4.4-6 3.2M-7 1.6l1.4 3.1" />
            <path className="carriage-guide" d="M-6.5 4.2-5 -3.6M6.5 4.2 5 -3.6" />
            <g className="carriage-lever"><path d="M-17 7-25.5 .8" /><circle cx="-26.4" cy=".2" r="1.3" /></g>
            <path className="carriage-arms" d="M-25 8.5h50" />
            {[-24.5, 24.5].map((cx) => <g key={cx} className="carriage-roller">
              <circle cx={cx} cy="8.5" r="2.8" /><path d={`M${cx - 2.8} 8.5h5.6M${cx} 5.7v5.6`} />
            </g>)}
            <path className="carriage-body" d="M-16.5 4h33l3 2.6v3.8l-3 2.6h-33l-3 -2.6v-3.8Z" />
            <path className="carriage-bevel" d="M-15.6 5.2h31.2" />
            <path className="carriage-engraving" d="M-15 7.2h7.5M-15 9h6M-15 10.8h7.5M15 7.2H7.5M15 9H9M15 10.8H7.5" />
            <path className="carriage-star" d="M0 4.6.9 7.6 4.6 8.5.9 9.4 0 12.4-.9 9.4-4.6 8.5-.9 7.6Z" />
          </g>
        </svg>
      </div>
    </div>
  </div>;
}
