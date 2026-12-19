import { drift } from './maple';
import { StillScene, type Light } from './StillScene';

const moon = { x: 588, y: 336 };
/** A few quiet stars in the open sky, always in the same places. The moon's own light hides those near it. */
const stars: readonly Light[] = Array.from({ length: 170 }, (_, n) => {
  const chance = (of: number) => drift(n, of) / 2 + .5;
  return { x: chance(3) * 1000, y: 18 + chance(17) * 260, size: 2.6 + chance(29) ** 3 * 2.6, light: .3 + chance(41) * .4, rate: .07 + chance(53) * .13, seed: n + 200 };
}).filter(({ x, y }) => Math.hypot(x - moon.x, y - moon.y) > 150);

/** A moonlit lake beside a ruined abbey: thin cloud in the open sky, a few stars, and light on the moon's path. */
export class NightScene extends StillScene {
  constructor(host: HTMLElement) {
    super(host, {
      name: 'night', width: 1000, height: 750, foot: 742,
      // The abbey stands on the left. On the right the moon itself stays in view, with the castle beyond it where there is room.
      start: (span, right) => right ? Math.min(470, 996 - span) : Math.max(4, 330 - span),
      // Two ribbons in one wind, slow enough to be noticed only after looking away. Their joins never meet in the same place.
      ribbons: [{ y: 62, size: 1, speed: .5, light: .42 }, { y: 34, size: 1.37, speed: .32, light: .34 }],
      shore: 396,
      water: { top: 402, bottom: 604, horizon: 388 },
      lift: { midnight: [30, 34, 40], parchment: [8, 8, 7] },
      lights: (tone) => tone === 'parchment' ? [] : stars, // On pale paper a star would only be a speck
      sway: [.32, .08],
      inSky: true,
      color: '226 222 205',
    });
  }
}
