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
  field: ManuscriptField | null;
  selections: Partial<Record<ManuscriptField, TextSelection>>;
  scrollTop: number;
  modified: boolean;
};

export function createDraft(id: string, title = '', body = '', preset: Typography['preset'] = 'manuscript'): ManuscriptDraft {
  return {
    id, title, body, typography: { preset, textSize: 100 }, atmosphere: 'midnight',
    field: null, selections: {}, scrollTop: 0, modified: false,
  };
}
