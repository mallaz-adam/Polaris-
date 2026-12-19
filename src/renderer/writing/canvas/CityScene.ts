import { StillScene } from './StillScene';

const clock = 269;
/** The gas lamps along the embankment and the lit clock, where the painter placed them: column, row and width. */
const lamps = [[894, 322, 30], [919, 365, 20], [926, 390, 18], [922, 404, 15], [911, 412, 14], [902, 418, 13], [880, 422, 12], [861, 425, 11], [936, clock, 34], [384, 425, 12], [473, 425, 12], [1072, 423, 11]] as const;

/**
 * An old city beside its river, under a moon. Stone, bridge, boats and people never move.
 * Mist hangs low in the open sky behind the towers, gaslight breathes, and the water carries the moon and the lamps.
 */
export class CityScene extends StillScene {
  constructor(host: HTMLElement) {
    super(host, {
      name: 'city', width: 1199, height: 712, foot: 707,
      // The moon and its path stand on the left, the clock tower and the lamps on the right. Wider windows open on more of the river.
      start: (span, right) => right ? Math.min(828 - Math.max(0, span - 150) * .3, 1195 - span) : Math.max(4, 515 - span),
      ribbons: [{ y: 232, size: .8, speed: -.4, light: .4 }, { y: 250, size: 1.13, speed: -.26, light: .32 }],
      shore: 448,
      water: { top: 452, bottom: 700, horizon: 434 },
      lift: { midnight: [22, 23, 20], parchment: [9, 8, 6] },
      lights: (tone, unit) => lamps.map(([x, y, size], n) => ({ x, y, size: size * unit, light: tone === 'midnight' ? .17 : .12, rate: .21 + n % 5 * .035, seed: n + 400, ...(y === clock && { color: '214 132 48' }) })),
      sway: [.5, .12],
      color: '244 206 138',
    });
  }
}
