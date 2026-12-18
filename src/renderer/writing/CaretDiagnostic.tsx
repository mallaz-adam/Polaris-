import { useEffect, useState, type RefObject } from 'react';
import { readCaretGeometry, type CaretGeometry } from './caretGeometry';
import { findWritingScrollport } from './writingViewport';

export function CaretDiagnostic({ root, composing }: {
  root: RefObject<HTMLElement | null>;
  composing: RefObject<boolean>;
}) {
  const [geometry, setGeometry] = useState<CaretGeometry | null>(null);
  const [marker, setMarker] = useState<DOMRect>();

  useEffect(() => {
    const article = root.current;
    if (!article) return;
    const scrollport = findWritingScrollport(article);
    if (!scrollport) return;
    let frame = 0;

    function schedule() {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const field = document.activeElement;
        const cube = article!.querySelector<HTMLElement>('.live-ember:not([hidden])');
        setMarker(cube?.getBoundingClientRect());
        const kind = field instanceof HTMLElement ? field.dataset.manuscriptField : undefined;
        setGeometry(field instanceof HTMLElement && article!.contains(field) && (kind === 'title' || kind === 'body')
          ? readCaretGeometry(field, kind, scrollport!, composing.current)
          : null);
      });
    }

    const events = ['focusin', 'focusout', 'input', 'compositionstart', 'compositionend', 'transitionend'] as const;
    for (const event of events) article.addEventListener(event, schedule);
    document.addEventListener('selectionchange', schedule);
    document.fonts.addEventListener('loadingdone', schedule);
    scrollport.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    const observer = new ResizeObserver(schedule);
    const changes = new MutationObserver(schedule);
    changes.observe(article.querySelector('.live-ember')!, { attributes: true });
    observer.observe(article);
    observer.observe(scrollport);
    schedule();

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      changes.disconnect();
      for (const event of events) article.removeEventListener(event, schedule);
      document.removeEventListener('selectionchange', schedule);
      document.fonts.removeEventListener('loadingdone', schedule);
      scrollport.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [root, composing]);

  const view = geometry?.viewport;
  const relative = geometry?.scroll;
  const selection = geometry?.selection;

  return (
    <aside className="caret-diagnostic" aria-label="Caret diagnostic" aria-hidden="true">
      {view && geometry.visible && (
        <svg className="caret-guide" aria-hidden="true">
          <line className="caret-guide-line" x1={view.line.left} x2={view.line.right} y1={view.line.bottom} y2={view.line.bottom} />
          <line className="caret-guide-tick" x1={view.caret.x} x2={view.caret.x} y1={view.line.bottom + 1} y2={view.line.bottom + 8} />
        </svg>
      )}
      <output
        className="caret-readout"
        data-focused={Boolean(geometry?.focused)}
        data-composing={Boolean(geometry?.composing)}
        data-anchor={selection?.anchor} data-focus={selection?.focus}
        data-source={geometry?.source ?? undefined}
        data-x={view?.caret.x} data-y={view?.caret.y} data-line-top={view?.line.top}
        data-scroll-x={relative?.caret.x} data-scroll-y={relative?.caret.y}
      >
        <strong>Caret diagnostic</strong>
        {geometry
          ? <>
              <span>{geometry.field === 'title' ? 'Title' : 'Body'} · {geometry.composing ? 'composing' : selection?.collapsed ? 'insertion' : 'selection'}</span>
              {selection && <span>UTF-16 · {selection.anchor} → {selection.focus}</span>}
              {view && relative && <span>Viewport · {Math.round(view.caret.x)}, {Math.round(view.caret.y)}</span>}
              {relative && <span>Scroll · {Math.round(relative.caret.x)}, {Math.round(relative.caret.y)}</span>}
              {view && <span>Line · {view.line.height.toFixed(1)} px · {geometry.source}</span>}
              {view && <span>{marker
                ? `Ember Δx ${(marker.left + 2.5 - view.caret.x).toFixed(2)} · bottom ${(marker.top - view.line.bottom).toFixed(1)}`
                : 'Ember hidden'}</span>}
            </>
          : <span>Focus a manuscript field.</span>}
      </output>
    </aside>
  );
}
