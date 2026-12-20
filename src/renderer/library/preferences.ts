import { defaultSound, personalities, type SoundSettings } from '../writing/sound/writingAudio';
import { atmospheres, typographyPresets, type Atmosphere, type Typography } from '../writing/draft';

export type CursorSettings = { native: boolean; carriage: boolean; light: number; focus: boolean }; // The carriage is the typewriter around the Ember
export const defaultCursor: CursorSettings = { native: false, carriage: false, light: 28, focus: true };

export const paintings = ['autumn', 'valley', 'winter', 'night', 'city'] as const;
export const canvasModes = ['off', 'still', 'living'] as const;
export type CanvasPreference = { scene: typeof paintings[number]; mode: typeof canvasModes[number] };

export const archiveOrders = ['updatedAt', 'createdAt'] as const;
export type ArchiveOrder = typeof archiveOrders[number];

export type Preferences = {
  lastManuscript: string | null;
  typography: Typography;
  atmosphere: Atmosphere;
  spellCheck: boolean;
  flow: boolean; // Typewriter Flow
  canvas: CanvasPreference;
  archiveOrder: ArchiveOrder;
  welcomed: boolean; // The first visit has been shown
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

export function readCanvas(value: unknown, fallback: CanvasPreference = { scene: 'autumn', mode: 'off' }): CanvasPreference {
  const { scene, mode } = fields(value);
  return {
    scene: paintings.find((id) => id === scene) ?? fallback.scene,
    mode: canvasModes.find((id) => id === mode) ?? fallback.mode,
  };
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
    flow: stored.flow === true,
    canvas: readCanvas(stored.canvas),
    archiveOrder: archiveOrders.find((id) => id === stored.archiveOrder) ?? 'updatedAt',
    welcomed: stored.welcomed === true,
    cursor: { native: cursor.native === true, carriage: cursor.carriage === true, light: within(cursor.light, 0, 50, defaultCursor.light), focus: cursor.focus !== false },
    sound: {
      enabled: sound.enabled === true,
      personality: personalities.find(({ id }) => id === sound.personality)?.id ?? defaultSound.personality,
      volume: within(sound.volume, 0, 100, defaultSound.volume),
      pace: sound.pace !== false,
    },
  };
}
