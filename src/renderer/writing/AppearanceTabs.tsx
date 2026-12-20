import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';

const sections = ['atmosphere', 'typography', 'instrument', 'sound'] as const;
type Section = typeof sections[number];
const labels: Record<Section, string> = { atmosphere: 'Scene', typography: 'Text', instrument: 'Cursor', sound: 'Sound' };

export function AppearanceTabs({ panels, keepEditorFocus }: {
  panels: Record<Section, ReactNode>;
  keepEditorFocus: (event: MouseEvent) => void;
}) {
  const id = useId();
  const tablist = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [{ index, direction }, setTab] = useState({ index: 0, direction: 1 });

  useLayoutEffect(() => {
    if (content.current) content.current.scrollTop = 0;
  }, [index]);

  function select(next: number) {
    setTab(current => next === current.index ? current : {
      index: next,
      direction: Math.sign(next - current.index),
    });
  }

  function navigate(event: KeyboardEvent<HTMLButtonElement>, from: number) {
    let next: number;
    switch (event.key) {
      case 'ArrowLeft': next = (from + sections.length - 1) % sections.length; break;
      case 'ArrowRight': next = (from + 1) % sections.length; break;
      case 'Home': next = 0; break;
      case 'End': next = sections.length - 1; break;
      default: return;
    }
    event.preventDefault();
    select(next);
    tablist.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  }

  return <>
    <div ref={tablist} role="tablist" aria-label="Appearance sections" className="appearance-tabs"
      style={{ '--section-index': index } as CSSProperties}>
      {sections.map((section, position) => <button
        type="button" role="tab" className="appearance-tab" data-section={section}
        key={section} id={id + '-' + section} aria-controls={id + '-panel-' + section}
        aria-selected={position === index} tabIndex={position === index ? 0 : -1}
        onMouseDown={keepEditorFocus} onKeyDown={event => navigate(event, position)}
        onClick={() => select(position)}
      >{labels[section]}</button>)}
    </div>
    <div ref={content} className="appearance-content" style={{ '--section-direction': direction } as CSSProperties}>
      {sections.map((section, position) => <div
        key={section} role="tabpanel" className="appearance-section" hidden={position !== index}
        id={id + '-panel-' + section} aria-labelledby={id + '-' + section}
      >{panels[section]}</div>)}
    </div>
  </>;
}
