import { useEffect, useState, type RefObject } from 'react';
import type { ManuscriptLibrary } from '../library/ManuscriptLibrary';
import { SceneCards, type CanvasChoice } from './canvas/SceneGallery';
import { hasPaintings } from './canvas/pictures';

/** Shown once, to a writer who has never seen the scenes. It takes no focus, and the first word sends it away. */
export function Welcome({ library, room, canvas }: { library: ManuscriptLibrary; room: RefObject<HTMLElement | null>; canvas: CanvasChoice }) {
  const [stage, setStage] = useState<'open' | 'leaving' | 'gone'>(hasPaintings && !library.preferences.welcomed ? 'open' : 'gone');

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
    element.addEventListener('input', leave, { once: true });
    return () => element.removeEventListener('input', leave);
  }, [stage]);

  if (stage === 'gone') return null;
  return <aside className="welcome" aria-label="Choose a scene" data-leaving={stage === 'leaving' || undefined} inert={stage === 'leaving'}>
    <div>
      <header>
        <strong>Where would you like to write?</strong>
        <button type="button" className="welcome-start" onMouseDown={(event) => event.preventDefault()} onClick={() => {
          leave();
          room.current?.querySelector<HTMLElement>('[data-manuscript-field="body"]')?.focus({ preventScroll: true });
        }}>Start writing</button>
      </header>
      <SceneCards {...canvas} />
      <p>Or just begin. Scenes, text, cursor and sound are always under Appearance, at the top.</p>
    </div>
  </aside>;
}
