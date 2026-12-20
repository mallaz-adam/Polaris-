import { useEffect, useState, type ReactNode, type RefObject } from 'react';
import type { ManuscriptLibrary } from '../library/ManuscriptLibrary';
import { SceneCards, type CanvasChoice } from './canvas/SceneGallery';
import { hasPaintings } from './canvas/pictures';
import { CursorControls } from './EmberSettings';
import { ToolIcon } from './ToolIcon';

const star = <span className="north-star" data-concept="engraving" data-refinement="original" data-scale="small" />;
const places = [
  { icon: <ToolIcon tool="appearance" />, name: 'Appearance', note: 'Scenes, page color, text, cursor and sound' },
  { icon: <ToolIcon tool="archive" />, name: 'Archive', note: 'Everything you have written, and finished articles' },
  { icon: <ToolIcon tool="save" />, name: 'Save', note: 'Polaris saves by itself. Finish or export here' },
  { icon: <ToolIcon tool="notes" />, name: 'Notes', note: <>At the right edge, beside your words. <kbd>Ctrl Shift M</kbd></> },
  { icon: star, name: 'Solitude', note: <>The star leaves only you and the page. <kbd>F11</kbd></> },
];

/** A few short steps for a writer's first visit. It takes no focus, and the first word sends it away. */
export function Welcome({ library, room, canvas, onCarriage, text }: {
  library: ManuscriptLibrary;
  room: RefObject<HTMLElement | null>;
  canvas: CanvasChoice;
  onCarriage: () => void;
  text: ReactNode; // The same typefaces as in Appearance
}) {
  const [stage, setStage] = useState<'open' | 'leaving' | 'gone'>(hasPaintings && !library.preferences.welcomed ? 'open' : 'gone');
  const [step, setStep] = useState(0);

  function leave() {
    setStage('leaving');
    library.remember({ welcomed: true });
  }

  useEffect(() => {
    const element = room.current;
    if (stage === 'gone' || !element) return;
    if (stage === 'leaving') {
      const timer = window.setTimeout(() => setStage('gone'), 450);
      return () => window.clearTimeout(timer);
    }
    element.addEventListener('input', begin);
    return () => element.removeEventListener('input', begin);
    // Moving the cursor's light is also an input. Only words send the welcome away.
    function begin(event: Event) {
      if (event.target instanceof HTMLElement && event.target.matches('.manuscript-field')) leave();
    }
  }, [stage]);

  if (stage === 'gone') return null;
  const steps: { name: string; title: string; content: ReactNode }[] = [
    { name: 'Welcome', title: 'A quiet room for your writing', content: <div className="welcome-about">
      <p>Polaris is a place to write essays, stories and thoughts, and nothing else. Your words stay on this computer and are saved as you write. Polaris never goes online.</p>
      <ul>
        <li><b>A place beside the page.</b> A scene lives in the margins and rests while you type.</li>
        <li><b>Your own way of writing.</b> Choose the cursor, the typeface, the page color and a quiet sound.</li>
        <li><b>Finished pieces.</b> When something is done, Polaris sets it as an article you can read.</li>
      </ul>
      <p>Everything here can be changed later in Appearance. Start writing whenever you like.</p>
    </div> },
    { name: 'Place', title: 'Where would you like to write?', content: <SceneCards {...canvas} /> },
    { name: 'Cursor', title: 'What should follow your words?', content: <CursorControls onCarriage={onCarriage} /> },
    { name: 'Text', title: 'Choose how your words look', content: text },
    { name: 'Tools', title: 'Everything has its place', content: <ul className="welcome-places">
      {places.map(({ icon, name, note }) => <li key={name}><i aria-hidden="true">{icon}</i><span><b>{name}</b><small>{note}</small></span></li>)}
    </ul> },
  ];
  return <aside className="welcome" aria-label="Welcome to Polaris" data-leaving={stage === 'leaving' || undefined} inert={stage === 'leaving'}>
    <div>
      <div className="welcome-steps">
        {steps.map(({ name, title, content }, index) => <section key={name} data-away={index === step ? undefined : index < step ? 'before' : 'after'} inert={index !== step}>
          <strong>{title}</strong>
          {content}
        </section>)}
      </div>
      <footer onMouseDown={(event) => event.preventDefault()}>
        <nav aria-label="Introduction">
          {steps.map(({ name }, index) => <button type="button" key={name} aria-current={index === step ? 'step' : undefined} onClick={() => setStep(index)}>{name}</button>)}
        </nav>
        {step < steps.length - 1 && <button type="button" className="review-link" data-quiet onClick={() => setStep(step + 1)}>Next</button>}
        <button type="button" className="review-link welcome-start" data-primary onClick={() => {
          leave();
          room.current?.querySelector<HTMLElement>('[data-manuscript-field="body"]')?.focus({ preventScroll: true });
        }}>Start writing</button>
      </footer>
    </div>
  </aside>;
}
