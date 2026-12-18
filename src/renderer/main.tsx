import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './identity/tokens.css';
import './identity/symbols/symbols.css';
import './identity/type/type.css';
import { App } from './App';
import { CursorPreferences } from './writing/EmberSettings';
import { WritingSoundProvider } from './writing/sound/WritingSound';

const root = document.getElementById('root');

if (!root) {
  throw new Error('Polaris renderer root is missing.');
}

createRoot(root).render(
  <StrictMode>
    <WritingSoundProvider><CursorPreferences><App /></CursorPreferences></WritingSoundProvider>
  </StrictMode>,
);
