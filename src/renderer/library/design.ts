import { atmospheres, type Atmosphere, type Typography } from '../writing/draft';
import { paintings, readAtmosphere, readTypography, type CanvasPreference } from './preferences';

/** What a finished piece is dressed in: the scene, page color and typeface it was last written in. */
export type Design = { scene: CanvasPreference['scene'] | null; atmosphere: Atmosphere; typography: Typography };

export function designOf({ canvas, atmosphere, typography }: { canvas: CanvasPreference; atmosphere: Atmosphere; typography: Typography }): Design {
  return { scene: canvas.mode === 'off' ? null : canvas.scene, atmosphere, typography: { ...typography } };
}

export function readDesign(value: unknown): Design {
  const { scene, atmosphere, typography } = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
  return { scene: paintings.find((id) => id === scene) ?? null, atmosphere: readAtmosphere(atmosphere, atmospheres[0]), typography: readTypography(typography) };
}

export const sameDesign = (a: Design, b: Design) => JSON.stringify(a) === JSON.stringify(b);
