import { defaultSound, personalities, type SoundSettings } from '../writing/sound/writingAudio';
import { atmospheres, typographyPresets, type Atmosphere, type Typography } from '../writing/draft';

export type CursorSettings = { native: boolean; light: number };
export const defaultCursor: CursorSettings = { native: false, light: 28 };

export type Preferences = {
  lastManuscript: string | null;
  typography: Typography;
  atmosphere: Atmosphere;
  spellCheck: boolean;
  cursor: CursorSettings;
  sound: SoundSettings;
};

// Files can be edited or come from another version. Anything unexpected falls back.
function fields(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? value as Record<string, unknown> : {};
}

function within(value: unknown, min: number, max: number, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : fallback;
}

export function readTypography(value: unknown, fallback: Typography = { preset: 'manuscript', textSize: 100 }): Typography {
  const { preset, textSize } = fields(value);
  return {
    preset: typographyPresets.find(({ id }) => id === preset)?.id ?? fallback.preset,
    textSize: within(textSize, 80, 150, fallback.textSize),
  };
}

export function readAtmosphere(value: unknown, fallback: Atmosphere = 'midnight'): Atmosphere {
  return atmospheres.find((id) => id === value) ?? fallback;
}

export function readPreferences(value: unknown): Preferences {
  const stored = fields(value);
  const cursor = fields(stored.cursor);
  const sound = fields(stored.sound);
  return {
    lastManuscript: typeof stored.lastManuscript === 'string' ? stored.lastManuscript : null,
    typography: readTypography(stored.typography),
    atmosphere: readAtmosphere(stored.atmosphere),
    spellCheck: stored.spellCheck === true,
    cursor: { native: cursor.native === true, light: within(cursor.light, 0, 50, defaultCursor.light) },
    sound: {
      enabled: sound.enabled === true,
      personality: personalities.find(({ id }) => id === sound.personality)?.id ?? defaultSound.personality,
      volume: within(sound.volume, 0, 100, defaultSound.volume),
    },
  };
}
