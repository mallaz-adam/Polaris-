import type { Design } from '../library/design';
import type { CanvasPreference } from '../library/preferences';

export type ManuscriptField = 'title' | 'body';

export const atmospheres = ['midnight', 'parchment', 'forest', 'sepia'] as const;
export type Atmosphere = typeof atmospheres[number];

export const typographyPresets = [
  { id: 'manuscript', name: 'Manuscript', family: 'EB Garamond' },
  { id: 'philosopher', name: 'Philosopher', family: 'Literata' },
  { id: 'novelist', name: 'Novelist', family: 'Crimson Pro' },
  { id: 'letter', name: 'Letter', family: 'Courier Prime' },
] as const;

export type Typography = {
  // Review samples can still show the unmodified Phase 04 layout studies.
  preset: typeof typographyPresets[number]['id'] | 'study';
  textSize: number; // Percent of the preset's native size
};

export type TextSelection = {
  anchor: number;
  focus: number;
};

export type ManuscriptDraft = {
  id: string;
  title: string;
  body: string;
  typography: Typography;
  atmosphere: Atmosphere;
  canvas: CanvasPreference;
  field: ManuscriptField | null;
  selections: Partial<Record<ManuscriptField, TextSelection>>;
  scrollTop: number;
  modified: boolean;
  createdAt: number;
  updatedAt: number; // Last change to the words
  stored: boolean; // It is in the library
  finished?: { at: number; design: Design }; // Kept as an article
};

export function createDraft(id: string, title = '', body = '', preset: Typography['preset'] = 'manuscript'): ManuscriptDraft {
  const now = Date.now();
  return {
    id, title, body, typography: { preset, textSize: 100 }, atmosphere: 'midnight',
    canvas: { scene: 'autumn', mode: 'off' },
    field: null, selections: {}, scrollTop: 0, modified: false,
    createdAt: now, updatedAt: now, stored: false,
  };
}
