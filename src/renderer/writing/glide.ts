/** One step of a critically damped glide: it settles without overshooting, and can be given a new place at any moment. */
export function glideStep(value: number, speed: number, target: number, stiffness: number, elapsed: number) {
  const offset = value - target;
  const change = (speed + stiffness * offset) * elapsed;
  const fade = Math.exp(-stiffness * elapsed);
  return [target + (offset + change) * fade, (speed - stiffness * change) * fade] as const;
}

/** Words taken back: everything that follows the caret settles in about a tenth of a second. */
export const taking = 40;

/**
 * Where the typewriter's machine is, in window pixels, while it is shown. The Ember sits in its cradle,
 * so when words are taken back the two travel as one object instead of each in its own time.
 */
export const machine: { x?: number; moved?: (x: number | undefined, settled: boolean) => void } = {};
