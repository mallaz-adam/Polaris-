import { cityLights } from './cityLights';
import { DepthScene, type Depth, type DepthLayers, type Pen, type Side } from './DepthScene';
import { between, drift, ease, windAt } from './maple';
import { forget, narrowest, type Tone } from './PaintedScene';

/** The lamp on the quay and the one on the boat never go out. */
const panes = cityLights.filter(([depth]) => depth === 3);
const lamps = panes.filter(([, left], n) => !panes.slice(0, n).some(([, other]) => Math.abs(other - left) < 80));
/** Where the water meets what stands at each depth, so a light can be mirrored. */
const shore = [656, 690, 800] as const;
const kinds = [
  { size: 8, speed: 5, most: 7, every: 78 },
  { size: 15, speed: 8.5, most: 4, every: 150 },
  { size: 31, speed: 14, most: 2, every: 330 },
] as const;

type Kind = 0 | 1 | 2;
type Lantern = { x: number; y: number; kind: Kind; size: number; speed: number; seed: number; age: number; called: boolean };
type Window = { place: typeof cityLights[number]; kept: boolean; light: number; seed: number };

/**
 * A city the water took long ago. Someone still lights the lanterns: they climb between the towers and the mist.
 * Its windows remember. They wake when a hand passes, and go out again slowly.
 */
export class CityScene extends DepthScene {
  private shapes?: ImageBitmap;
  private lantern?: HTMLCanvasElement;
  private lanterns: [Lantern[], Lantern[]] = [[], []];
  private readonly windows: [Window[], Window[]];

  constructor(host: HTMLElement) {
    super(host, {
      name: 'city', extra: 'city-lights',
      start: (span, right) => right ? 1784 - span : 400 - span,
      mist: { midnight: '186 164 132', parchment: '250 244 230' },
      glow: { midnight: '255 124 38', parchment: '255 190 112' },
      dust: { midnight: '255 214 150', parchment: '150 112 62' },
      motes: [
        { count: 8, most: 50, size: [1, 1.8], speed: [-5, -2], sway: 6, light: .6 },
        { count: 6, most: 40, size: [1.4, 2.4], speed: [-8, -3], sway: 9, light: .7 },
        { count: 1.4, most: 9, size: [4, 7], speed: [-12, -6], sway: 12, light: .22 },
      ],
    });
    const all = cityLights.map((place, n): Window => ({ place, kept: n * 7 % 10 < 2, light: 0, seed: n + 3 }));
    this.windows = [all.filter(({ place }) => place[1] < 900), all.filter(({ place }) => place[1] >= 900)];
  }

  protected override answers(): [number, number] {
    const count = (n: 0 | 1) => this.lanterns[n].filter(({ called, age }) => called && age < 2.5).length;
    return [count(0), count(1)];
  }

  protected override furnish({ extra }: DepthLayers, tone: Tone) {
    this.shapes = extra!;
    this.lantern = paperLantern(tone);
    for (const side of this.sides) {
      const { index, span } = side;
      const wide = span / this.layout.unit;
      this.lanterns[index] = span < narrowest ? [] : ([0, 1, 2] as const).flatMap((kind) => {
        const { most, every } = kinds[kind];
        return Array.from({ length: Math.min(most, Math.max(1, Math.round(wide / every))) }, () => this.rise(side, kind, between(-60, shore[kind])));
      });
    }
  }

  protected override clear() {
    super.clear();
    forget(this.lantern);
    this.lantern = undefined;
  }

  private rise(side: Side, kind: Kind, y: number): Lantern {
    const { size, speed } = kinds[kind];
    const wide = side.span / this.layout.unit;
    // They keep to the outer part of the margin, where the scene is clearest.
    const out = Math.random() ** 1.25 * .86 + .04;
    return { x: side.start + wide * (side.index ? 1 - out : out), y, kind, size: size * between(.8, 1.2), speed: speed * between(.8, 1.25), seed: between(1, 900), age: y === shore[kind] ? 0 : 9, called: false };
  }

  protected override touch(x: number, y: number) {
    const { left, unit, originY } = this.layout;
    const side = this.sides[x < left ? 0 : 1];
    const own = this.lanterns[side.index];
    if (own.filter(({ called }) => called).length < 5) {
      const kind = Math.random() > .4 ? 1 : 2;
      own.push({ ...this.rise(side, kind, (y - originY) / unit), x: (x - side.from) / unit + side.start, age: 0, called: true });
    }
    for (const window of this.windows[side.index]) {
      const [sx, sy] = this.spot(side, window.place[1], window.place[2], window.place[0]);
      if (Math.hypot(sx + side.from - x, sy - y) < 230) window.light = Math.max(window.light, between(.6, 1));
    }
  }

  protected advance(dt: number, calm: number) {
    const { unit } = this.layout;
    const wind = windAt(this.time * .5);
    for (const side of this.sides) {
      if (side.span < narrowest) continue;
      const own = this.lanterns[side.index];
      for (let n = own.length - 1; n >= 0; n--) {
        const lantern = own[n]!;
        const { kind, seed, speed } = lantern;
        lantern.age += dt;
        const rate = ease(lantern.age / 3 + .15);
        lantern.y -= speed * (1 + .3 * drift(this.time * .2, seed)) * rate * calm * dt;
        lantern.x += (wind * 2.4 + drift(this.time * .13, seed + 5) * 4) * (.5 + kind * .5) * calm * dt;
        const [sx, sy] = this.spot(side, lantern.x, lantern.y, kind);
        const felt = this.near(side.from + sx, sy, 150);
        if (felt > .01) {
          lantern.x += this.hand.vx * .16 * felt * dt / unit;
          lantern.y += this.hand.vy * .12 * felt * dt / unit;
        }
        if (lantern.y > -70) continue;
        if (lantern.called) own.splice(n, 1);
        else own[n] = this.rise(side, kind, shore[kind]);
      }
      for (const window of this.windows[side.index]) {
        const [depth, x, y] = window.place;
        const [sx, sy] = this.spot(side, x, y, depth);
        const felt = this.near(side.from + sx, sy, 180) > .3;
        window.light += (Number(felt) - window.light) * (1 - Math.exp(-dt * (felt ? 3.2 : .32)));
      }
    }
  }

  protected within(pen: Pen, side: Side, depth: Depth) {
    const { time } = this;
    const paper = this.tone === 'parchment';
    if (depth && depth < 3) this.kindle(pen, side, depth);
    if (depth === 0) {
      if (this.living) for (const lantern of this.lanterns[side.index]) this.mirror(pen, side, lantern);
      this.fog(pen, side, 470, 210, 3.4, paper ? .6 : .30, 0, 0);
      this.float(pen, side, 0);
    } else if (depth === 1) {
      this.fog(pen, side, 570, 150, -2.8, paper ? .6 : .26, 1, 500);
      this.float(pen, side, 1);
    } else if (depth === 2) {
      this.fog(pen, side, 660, 130, 4.4, paper ? .5 : .20, 2, 1100);
      this.float(pen, side, 2);
    } else {
      const { unit } = this.layout;
      for (const [n, [, left, top, wide, high]] of lamps.entries()) {
        const [x, y] = this.spot(side, left + wide / 2, top + high / 2, 3);
        if (x < -200 || x > side.span + 200) continue;
        const flame = 1 + .12 * drift(time * 1.3, n + 4) + .08 * drift(time * 4.1, n + 6);
        this.shine(pen, x, y, high * 4.6 * unit, .5 * flame);
        this.shine(pen, x, y, high * 1.5 * unit, .4 * flame);
      }
      this.kindle(pen, side, depth);
    }
  }

  /** Windows that are kept burn low and steady. The others only answer. */
  private kindle(pen: Pen, side: Side, depth: Depth) {
    const { unit } = this.layout;
    const paper = this.tone === 'parchment';
    const scale = this.shapes!.width / 1800;
    for (const { place, kept, light, seed } of this.windows[side.index]) {
      const [at, x, y, wide, high] = place;
      if (at !== depth) continue;
      const lit = at === 3 ? 1 : Math.max(light, kept ? .66 + .22 * drift(this.time * .4, seed) + .06 * drift(this.time * 2.3, seed + 1) : 0);
      if (lit < .02) continue;
      const [sx, sy] = this.spot(side, x, y, depth);
      if (sx + wide * unit < 0 || sx > side.span) continue;
      // The light falls on the wall first, so the window itself keeps its color.
      if (at !== 3) this.shine(pen, sx + wide * unit / 2, sy + high * unit * .6, Math.max(wide, high) * 1.5 * unit, lit * (paper ? .42 : .34));
      pen.globalAlpha = Math.min(1, lit * 1.05);
      pen.drawImage(this.shapes!, x * scale, y * scale, wide * scale, high * scale, sx, sy, wide * unit, high * unit);
    }
  }

  private strength({ y, age }: Lantern) { return this.living * ease(age / 1.6) * ease((y + 60) / 130); }

  private float(pen: Pen, side: Side, depth: Kind) {
    if (!this.living) return;
    const { unit } = this.layout;
    for (const lantern of this.lanterns[side.index]) {
      if (lantern.kind !== depth) continue;
      const [x, y] = this.spot(side, lantern.x, lantern.y, depth);
      const size = lantern.size * unit;
      const strength = this.strength(lantern);
      const flame = 1 + .14 * drift(this.time * 1.2, lantern.seed) + .07 * drift(this.time * 4.3, lantern.seed + 2);
      this.shine(pen, x, y + size * .2, size * 3.6, strength * .52 * flame);
      pen.save();
      pen.translate(x, y);
      pen.rotate(drift(this.time * .24, lantern.seed + 8) * .10);
      pen.globalAlpha = strength * [.86, .95, .97][depth]!;
      pen.drawImage(this.lantern!, -size * .62, -size * .8, size * 1.24, size * 1.6);
      pen.restore();
    }
  }

  /** The long broken light of a lantern in the water. */
  private mirror(pen: Pen, side: Side, lantern: Lantern) {
    const { unit, height } = this.layout;
    const ground = shore[lantern.kind];
    const y = ground + (ground - lantern.y) * .62;
    if (y > 1040) return;
    const [x, sy] = this.spot(side, lantern.x, y, 0);
    const strength = this.strength(lantern) * (1 - (y - ground) / 420);
    for (let n = -3; n <= 3; n++) {
      const row = sy + n * lantern.size * .85 * unit;
      if (row < 0 || row > height) continue;
      this.shine(pen, x + drift(this.time * .9 + n * 1.7, lantern.seed) * lantern.size * .3 * unit, row, lantern.size * 1.5 * unit, strength * .34 * (1 - Math.abs(n) / 4.4), .22);
    }
  }
}

/** Oiled paper over a light wooden frame, brightest just above the flame. */
function paperLantern(tone: Tone) {
  const canvas = document.createElement('canvas');
  canvas.width = 124;
  canvas.height = 160;
  const pen = canvas.getContext('2d')!;
  const dark = tone !== 'parchment';
  const body = new Path2D('M30 20Q62 8 94 20Q104 62 92 132Q62 142 32 132Q20 62 30 20Z');
  const light = pen.createRadialGradient(62, 112, 4, 62, 92, 92);
  for (const [at, color] of dark
    ? [[0, '#fff3cf'], [.28, '#ffcf7c'], [.62, '#f0963f'], [1, '#a94f1c']] as const
    : [[0, '#ffe2a4'], [.3, '#f4b65c'], [.65, '#d98232'], [1, '#a65a22']] as const) light.addColorStop(at, color);
  pen.fillStyle = light;
  pen.fill(body);
  pen.save();
  pen.clip(body);
  pen.strokeStyle = dark ? 'rgb(120 56 16 / .38)' : 'rgb(104 54 20 / .45)';
  pen.lineWidth = 2;
  for (const x of [44, 62, 80]) pen.stroke(new Path2D(`M${x} 8Q${62 + (x - 62) * 1.3} 70 ${x} 146`));
  pen.restore();
  pen.lineWidth = 4;
  pen.strokeStyle = dark ? 'rgb(96 44 14 / .85)' : 'rgb(92 48 18 / .9)';
  pen.stroke(new Path2D('M32 132Q62 142 92 132'));
  pen.lineWidth = 2.5;
  pen.stroke(new Path2D('M30 20Q62 8 94 20'));
  return canvas;
}
