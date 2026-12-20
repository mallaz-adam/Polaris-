import { useEffect, useRef, type CSSProperties, type RefObject } from 'react';
import { readCaretGeometry } from './caretGeometry';
import { findWritingScrollport } from './writingViewport';
import { useEmber } from './EmberSettings';
import { glideStep, machine, taking } from './glide';

// Blink exposes a logical boundary without upstream/downstream affinity.
// At a wrap or bidi junction the neighboring glyphs may have no shared edge.
export function uncertain(selection: Selection, x: number, y: number) {
  const node = selection.focusNode;
  if (!(node instanceof Text)) return true;
  const offset = selection.focusOffset;
  // The final glyph of a mixed paragraph has only one neighbor. Chromium
  // can paint the caret at the far edge of that run even for a collapsed Range.
  if (offset === node.length || node.data[offset] === '\n') {
    const start = node.data.lastIndexOf('\n', offset - 1) + 1;
    const paragraph = node.data.slice(start, offset);
    if (/[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/u.test(paragraph) &&
        /[\p{Number}\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}]/u.test(paragraph)) return true;
  }
  if (offset === 0 && node.previousSibling instanceof Text && !node.previousSibling.data.endsWith('\n')) return true;
  if (offset === node.length && node.nextSibling instanceof Text && !node.nextSibling.data.startsWith('\n')) return true;
  const probe = new Range();
  for (const i of [offset - 1, offset]) {
    if (i < 0 || i >= node.length || node.data[i] === '\n') continue;
    probe.setStart(node, i);
    probe.setEnd(node, i + 1);
    const rect = probe.getBoundingClientRect();
    if (!rect.height || y < rect.top || y > rect.bottom ||
        Math.min(Math.abs(rect.left - x), Math.abs(rect.right - x)) > 1) return true;
  }
  return false;
}

type Props = { root: RefObject<HTMLElement | null>; composing: RefObject<boolean> };

export function LiveEmber({ root, composing }: Props) {
  const cube = useRef<HTMLSpanElement>(null);
  const { native, timing, offset, opacity, light, extent, shape, movement, lineReturn } = useEmber();

  useEffect(() => {
    const article = root.current;
    const marker = cube.current;
    const port = article && findWritingScrollport(article);
    const toolbar = port?.querySelector('.room-toolbar');
    if (!article || !marker || !port || !toolbar || native) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const forced = matchMedia('(forced-colors: active)');
    let frame = 0;
    let edit = '';
    let lastInput = -Infinity;
    let interval = Infinity;
    let motion: Animation | undefined;
    let previous: { x: number; y: number; field: HTMLElement } | undefined;
    // A glide that deletions share. A new one only moves its end, so a held key is one unbroken movement.
    const glide = { frame: 0, x: 0, speed: 0, last: 0, left: 0 };
    const land = () => {
      cancelAnimationFrame(glide.frame);
      machine.moved = undefined;
      if (glide.frame && previous) marker.style.transform = `translate3d(${previous.x}px,${previous.y}px,0)`;
      glide.frame = glide.speed = 0;
    };
    const show = (x: number) => {
      glide.x = x;
      marker.style.transform = `translate3d(${x}px,${previous!.y}px,0)`;
    };
    const step = (now: number) => {
      if (!previous) return land();
      const elapsed = Math.min(.034, Math.max(0, (now - glide.last) / 1000));
      glide.last = now;
      const [x, speed] = glideStep(glide.x, glide.speed, previous.x, taking, elapsed);
      if (Math.abs(x - previous.x) < .1 && Math.abs(speed) < 4) return land();
      glide.speed = speed;
      show(x);
      glide.frame = requestAnimationFrame(step);
    };
    const takeBack = (from: number, left: number) => {
      const moving = glide.frame !== 0;
      glide.left = left;
      if (!moving) glide.x = from;
      if (machine.x !== undefined) {
        // The machine carries the light.
        cancelAnimationFrame(glide.frame);
        glide.frame = -1;
        machine.moved = (x, settled) => {
          if (x === undefined || !previous) return land();
          const here = x - glide.left - 2.5;
          // It may still be finishing the movement before this one.
          if (settled && Math.abs(here - previous.x) < 1) return land();
          show(here);
        };
        show(machine.x - left - 2.5);
      } else {
        show(glide.x);
        if (moving) return;
        glide.last = performance.now();
        glide.frame = requestAnimationFrame(step);
      }
    };
    const stop = () => {
      motion?.cancel();
      motion = undefined;
      edit = '';
    };

    const hide = () => {
      land();
      previous?.field.removeAttribute('data-ember');
      previous = undefined;
      marker.hidden = true;
      stop();
      lastInput = -Infinity;
    };

    const position = () => {
      frame = 0;
      const editor = document.activeElement;
      const selection = document.getSelection();
      if (!(editor instanceof HTMLElement) || !article.contains(editor) || !selection?.isCollapsed ||
          !document.hasFocus() || forced.matches || composing.current || document.hidden) return hide();
      const field = editor.dataset.manuscriptField;
      if (field !== 'title' && field !== 'body') return hide();
      const geometry = readCaretGeometry(editor, field, port, false, false);
      if (!geometry.visible || !geometry.viewport) return hide();
      const { caret, line } = geometry.viewport;
      if (geometry.source === 'range' && uncertain(selection, caret.x, caret.y + caret.height / 2)) return hide();
      const bounds = port.getBoundingClientRect();
      const top = line.bottom + offset;
      if (top < toolbar.getBoundingClientRect().bottom || top + 5 > bounds.bottom ||
          caret.x < bounds.left + 2.5 || caret.x + 2.5 > bounds.right) return hide();
      const origin = article.getBoundingClientRect();
      const x = caret.x - origin.left - 2.5;
      const y = top - origin.top;
      if (previous?.field === editor && Math.abs(previous.x - x) < .05 && Math.abs(previous.y - y) < .05) {
        edit = '';
        return;
      }
      if (previous?.field !== editor) hide();
      const destination = `translate3d(${x}px,${y}px,0)`;
      const from = glide.frame ? glide.x : previous?.x ?? x;
      const deleted = edit.startsWith('delete') && previous && Math.abs(y - previous.y) < 1 && movement !== 'Immediate' && !reduced.matches;
      if (!deleted) land();
      marker.style.transform = destination;
      motion?.cancel();
      if (deleted) {
        previous = { x, y, field: editor };
        takeBack(from, origin.left);
      } else if (previous && edit && !reduced.matches) {
        const dx = from - x;
        const dy = y - previous.y;
        if (Math.abs(dy) < 1 && Math.abs(dx) <= 38 && edit === 'insertText') {
          const adaptive = interval < 40 ? 0 : interval < 70 ? 18 : interval < 150 ? 35 : 52;
          const duration = movement === 'Immediate' ? 0 : movement === 'Fixed' ? timing : adaptive;
          if (duration) motion = marker.animate([
            { transform: `translate3d(${from}px,${previous.y}px,0)` },
            { transform: destination },
          ], { duration, easing: 'cubic-bezier(.2,.7,.35,1)' });
        } else if (!edit.startsWith('delete') && field === 'body' && Math.abs(dy - line.height) < 3 &&
                   lineReturn !== 'Precision' && marker.firstElementChild) {
          // The core has already landed. Only the reflection can travel.
          const literary = lineReturn === 'Literary Return';
          const drift = literary ? Math.sign(dx) * Math.min(12, Math.abs(dx) / 4) : 0;
          motion = marker.firstElementChild.animate([
            { opacity: 0, transform: `translate(${drift}px, ${literary ? -5 : 0}px)` },
            { opacity: getComputedStyle(marker.firstElementChild).opacity, transform: 'none' },
          ], { duration: literary ? 150 : 105, easing: 'cubic-bezier(.18,.58,.32,1)' });
        }
      }
      marker.hidden = false;
      editor.setAttribute('data-ember', '');
      previous = { x, y, field: editor };
      edit = '';
    };

    const schedule = () => { frame ||= requestAnimationFrame(position); };
    const abort = new AbortController();
    const options = { signal: abort.signal };
    article.addEventListener('input', event => {
      const pending = !!edit;
      stop();
      const now = performance.now();
      interval = now - lastInput;
      lastInput = now;
      if (!pending && event instanceof InputEvent && !event.isComposing &&
          (event.inputType.startsWith('delete') || ['insertText', 'insertLineBreak', 'insertParagraph'].includes(event.inputType))
          && (event.data?.length ?? 0) <= 2) edit = event.inputType;
      schedule();
    }, options);
    for (const event of ['focusout', 'compositionstart', 'pointerdown']) article.addEventListener(event, hide, options);
    const interrupt = () => { stop(); schedule(); };
    for (const event of ['focusin', 'compositionend', 'pointerup']) article.addEventListener(event, schedule, options);
    article.addEventListener('keydown', interrupt, options);
    window.addEventListener('blur', hide, options);
    window.addEventListener('focus', schedule, options);
    window.addEventListener('resize', interrupt, options);
    // Typewriter Flow carries the Ember along with the page, so its own small movement may finish.
    port.addEventListener('scroll', () => port.dataset.flowing === undefined ? interrupt() : schedule(), { ...options, passive: true });
    document.addEventListener('selectionchange', schedule, options);
    document.addEventListener('visibilitychange', schedule, options);
    document.fonts.addEventListener('loadingdone', interrupt, options);
    reduced.addEventListener('change', interrupt, options);
    forced.addEventListener('change', schedule, options);
    const resize = new ResizeObserver(schedule);
    resize.observe(article);
    resize.observe(port);
    const changes = new MutationObserver(interrupt);
    changes.observe(article.parentElement!, { attributes: true, attributeFilter: ['data-typography', 'data-literary', 'data-study', 'style'] });
    position();
    return () => {
      abort.abort();
      cancelAnimationFrame(frame);
      changes.disconnect();
      resize.disconnect();
      hide();
    };
  }, [root, composing, native, timing, offset, movement, lineReturn]);

  return <span ref={cube} className="live-ember" hidden aria-hidden="true"
    data-shape={shape}
    style={{ '--cube-alpha': opacity + '%', '--light-alpha': light + '%', '--extent': extent + 'px' } as CSSProperties}>
    <span className="ember-light" />
  </span>;
}
