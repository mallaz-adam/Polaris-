import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './identity/tokens.css';
import './base.css';
import './identity/symbols/symbols.css';
import './identity/type/type.css';
import { App } from './App';
import { ManuscriptLibrary } from './library/ManuscriptLibrary';
import { CursorPreferences } from './writing/EmberSettings';
import { WritingSoundProvider } from './writing/sound/WritingSound';

const root = document.getElementById('root');

if (!root) {
  throw new Error('Polaris renderer root is missing.');
}

// A library that cannot open still leaves a page to write on. Saving then reports its own failure.
const opened = await window.polarisDesktop?.openLibrary().catch((error: unknown) => {
  console.error('Polaris could not open its library.', error);
  return undefined;
});
const library = new ManuscriptLibrary(opened);
const review = window.location.hash === '#writing-review' ? await import('./review') : undefined;

window.addEventListener('beforeunload', (event) => {
  if (!library.close()) event.preventDefault();
});

createRoot(root).render(
  <StrictMode>
    <WritingSoundProvider initial={library.preferences.sound} onChange={(sound) => library.remember({ sound })}>
      <CursorPreferences initial={library.preferences.cursor} onChange={(cursor) => library.remember({ cursor })}>
        <App library={library} review={review} />
      </CursorPreferences>
    </WritingSoundProvider>
  </StrictMode>,
);
