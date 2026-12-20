/** The painting's own measurements, in pixels of the original 1000 × 1500 sheet. */
export const treeOrigin = { x: 40, y: 580 };
export const treeSize = { width: 800, height: 920 };
export const sealSize = { width: 78, height: 114 };
export const baseLine = 1470; // Painted ground that meets the lower edge of the window
export const canopyTop = 590;
export const trunk = 325;
export const cell = 52;

/** Where each airborne leaf's stem ends, measured from the middle of its cell. */
const stems = [[2, -12], [-15, 8], [8, -17], [-2, -12], [-16, -18], [-17, 2], [-4, -12], [-13, -17], [-2, -12]] as const;

/** The airborne leaves by color, so one can stand in for foliage of either kind. */
export const specimens = { red: [1, 7, 4], orange: [0, 2, 3, 5, 6, 8] } as const;

const slope = [[40, 1308], [270, 1325], [380, 1362], [470, 1386], [560, 1412], [660, 1440], [780, 1478], [1000, 1560]] as const;

export function groundAt(x: number) {
  for (let i = 1; i < slope.length; i++) {
    const [x0, y0] = slope[i - 1]!;
    const [x1, y1] = slope[i]!;
    if (x <= x1) return y0 + (y1 - y0) * Math.max(0, (x - x0) / (x1 - x0));
  }
  return 1560;
}

export function mix(a: number, b: number, t: number) { return a + (b - a) * t; }
export function ease(t: number) { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c); }
export function between(low: number, high: number) { return low + Math.random() * (high - low); }

/** Smooth, non-repeating drift in [-1, 1]. Hashing lattice points avoids a visible period. */
export function drift(t: number, seed: number) {
  const i = Math.floor(t);
  const at = (n: number) => {
    const v = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
    return (v - Math.floor(v)) * 2 - 1;
  };
  return mix(at(i), at(i + 1), ease(t - i));
}

/** One wind for the whole scene: a slow swell with a lighter, quicker breath inside it. */
export function windAt(t: number) {
  return drift(t / 6.5, 3) * .72 + drift(t / 2.3, 8) * .28;
}

export type Leaf = {
  specimen: number;
  behind: boolean;
  phase: 'stirring' | 'falling' | 'resting' | 'fading';
  age: number; // Seconds in this phase
  hold: number; // Length of the stirring or resting phase
  pivot: { x: number; y: number };
  x: number; y: number; vx: number; vy: number;
  angle: number; spin: number;
  tilt: number; roll: number;
  speed: number; // Terminal speed lying flat against the air
  scale: number;
  restAngle: number;
  startY: number;
  landing: number;
  depth: number;
  seed: number;
  near: number; // Distance from the eye: above 1 is nearer, larger and quicker
  shade: number; // This leaf's own tone, from 0 in light to .25 in shadow
  opacity: number;
};

/** Rotation at which a leaf hangs from its stem. */
export function hanging(specimen: number, lean: number) {
  const [x, y] = stems[specimen]!;
  return -Math.PI / 2 - Math.atan2(y, x) + lean;
}

export function centerFrom(pivot: { x: number; y: number }, specimen: number, angle: number, size: number) {
  const [x, y] = stems[specimen]!;
  const cos = Math.cos(angle) * size;
  const sin = Math.sin(angle) * size;
  return { x: pivot.x - (x * cos - y * sin), y: pivot.y - (x * sin + y * cos) };
}

export const attachedSize = .74;
export const restingTilt = .42;

export type Bounds = { left: number; right: number; height: number; unit: number; ground: (x: number) => number };

const hold = (value: number, { left, right }: Bounds) => Math.min(right, Math.max(left, value));

/** Advances one leaf by a small fixed step. Returns false once it has gone. */
export function advance(leaf: Leaf, dt: number, time: number, breeze: number, bounds: Bounds) {
  leaf.age += dt;
  const wind = windAt(time) * breeze;

  if (leaf.phase === 'stirring') {
    const effort = ease(leaf.age / leaf.hold);
    const target = leaf.restAngle + drift(time * 1.5, leaf.seed) * .5 * effort + wind * .22 * effort;
    const previous = leaf.angle;
    leaf.angle += (target - leaf.angle) * Math.min(1, dt * 5);
    leaf.spin = (leaf.angle - previous) / dt;
    leaf.tilt = restingTilt + drift(time * 1.1, leaf.seed + 5) * .25 * effort;
    const next = centerFrom(leaf.pivot, leaf.specimen, leaf.angle, attachedSize * bounds.unit);
    leaf.vx = (next.x - leaf.x) / dt;
    leaf.vy = (next.y - leaf.y) / dt;
    leaf.x = next.x;
    leaf.y = next.y;
    if (leaf.age >= leaf.hold) {
      leaf.phase = 'falling';
      leaf.age = 0;
      leaf.roll = between(-.5, .5);
      leaf.startY = leaf.y;
      // The stem lets go softly. Whatever swing it had carries on.
      leaf.vx = Math.max(-9, Math.min(9, leaf.vx));
      leaf.vy = Math.max(-2, Math.min(4, leaf.vy));
    }
    return true;
  }

  if (leaf.phase === 'falling') {
    // A leaf rocks like a plate in water: a weak restoring pull, light damping and uneven air.
    const gust = drift(time * .85, leaf.seed) * 4.6 + drift(time * 2.1, leaf.seed + 9) * 1.5;
    leaf.roll += (-3.1 * Math.sin(leaf.tilt) - .62 * leaf.roll + gust + wind * .8) * dt;
    leaf.tilt += leaf.roll * dt;
    const face = Math.abs(Math.cos(leaf.tilt));
    // Broad to the air it nearly hovers. Edge-on it slips down and sideways.
    // It gathers speed over its first two seconds, and the air never holds it quite evenly.
    const gather = .3 + .7 * ease(leaf.age / 2.2);
    const sink = leaf.speed * gather * (.66 + .85 * (1 - face)) * (1 + drift(time * .37, leaf.seed + 2) * .22);
    let slide = gather * (wind * 11 + Math.sin(leaf.tilt * 2) * 8 + drift(time * .29, leaf.seed + 7) * 7);
    const room = 30;
    slide += Math.max(0, bounds.left + room - leaf.x) * .55 - Math.max(0, leaf.x - (bounds.right - room)) * .55;
    leaf.vx += (slide - leaf.vx) * Math.min(1, dt * 1.25);
    leaf.vy += (sink - leaf.vy) * Math.min(1, dt * 1.5);
    leaf.x = hold(leaf.x + leaf.vx * dt, bounds);
    leaf.y += leaf.vy * dt;
    leaf.spin += (-.55 * leaf.spin + leaf.vx * .022 + drift(time * .6, leaf.seed + 4) * .42) * dt;
    leaf.angle += leaf.spin * dt;
    leaf.landing = bounds.ground(leaf.x) + leaf.depth;
    const progress = (leaf.y - leaf.startY) / Math.max(1, leaf.landing - leaf.startY);
    leaf.scale = mix(attachedSize, attachedSize * leaf.near, ease(progress * 1.6));
    if (leaf.y >= leaf.landing) {
      leaf.phase = 'resting';
      leaf.age = 0;
      leaf.hold = between(6, 11);
    }
    return leaf.y < bounds.height + 30;
  }

  if (leaf.phase === 'resting') {
    // It slides a little, then lies against the slope.
    const brake = Math.exp(-dt * 3.2);
    leaf.vx *= brake;
    leaf.spin *= brake;
    leaf.x = hold(leaf.x + leaf.vx * dt * .6, bounds);
    leaf.angle += leaf.spin * dt;
    const turns = Math.round(leaf.tilt / Math.PI) * Math.PI;
    const flat = turns + Math.sign(leaf.tilt - turns || 1) * 1.08;
    leaf.tilt += (flat - leaf.tilt) * Math.min(1, dt * 2.6);
    leaf.y += (bounds.ground(leaf.x) + leaf.depth - leaf.y) * Math.min(1, dt * 3);
    if (leaf.age >= leaf.hold) {
      leaf.phase = 'fading';
      leaf.age = 0;
    }
    return true;
  }

  leaf.opacity = 1 - ease(leaf.age / 4);
  return leaf.age < 4;
}
