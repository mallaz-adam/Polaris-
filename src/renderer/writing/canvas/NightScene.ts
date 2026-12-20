import { DepthScene, round, tinted, type Depth, type DepthLayers, type Pen, type Side } from './DepthScene';
import { between, drift, ease, windAt } from './maple';
import { forget, type Tone } from './PaintedScene';

const horizon = 665;
const moon = { x: 1615, y: 150 };
const chimney = { x: 1653, y: 585 };
const panes = [[1554, 735, 46], [1657, 735, 46], [1264, 758, 34]] as const; // Two windows and the lamp on the jetty
const grain = 3; // Scene units in one column of the northern lights
const rows = 223;

type Meteor = { x: number; y: number; age: number; slant: number; far: number; called: boolean };
type Ring = { x: number; y: number; age: number };

/** A few of the brighter stars breathe. The rest are part of the sky. */
const stars = Array.from({ length: 150 }, (_, n) => {
  const chance = (of: number) => drift(n, of) / 2 + .5;
  return { x: chance(3) * 1800, y: 12 + chance(17) * 400, size: 1.5 + chance(29) ** 3 * 2, rate: .16 + chance(53) * .3, seed: n + 200 };
}).filter(({ x, y }) => Math.hypot(x - moon.x, y - moon.y) > 120);

/**
 * A lake in the far north, long after everyone has gone to bed. The northern lights move over the mountains and in the water,
 * smoke leaves the one cabin that is awake, and frost glints in the air.
 */
export class NightScene extends DepthScene {
  private curtain?: HTMLCanvasElement;
  private readonly lights: [HTMLCanvasElement, HTMLCanvasElement] = [document.createElement('canvas'), document.createElement('canvas')];
  private star?: HTMLCanvasElement;
  private puff?: HTMLCanvasElement;
  private meteors: Meteor[] = [];
  private rings: Ring[] = [];
  private untilMeteor = between(14, 30);
  private turn: 0 | 1 = 0;

  constructor(host: HTMLElement) {
    super(host, {
      name: 'night', extra: 'night-aurora',
      // Narrow margins open on the mountains and the cabin, wide ones on the whole shore.
      start: (span, right) => right ? Math.min(1784 - span, 1552) : 372 - span,
      mist: { midnight: '150 190 205', parchment: '250 247 238' },
      glow: { midnight: '255 122 36', parchment: '255 196 120' },
      dust: { midnight: '224 240 255', parchment: '128 140 142' },
      motes: [
        { count: 20, most: 120, size: [.9, 1.5], speed: [3, 7], sway: 4, light: .9 },
        { count: 9, most: 60, size: [1.5, 2.5], speed: [6, 12], sway: 8, light: .9 },
        { count: 1.8, most: 12, size: [4, 8], speed: [12, 20], sway: 14, light: .3 },
      ],
    });
  }

  protected override answers(): [number, number] {
    const on = (right: boolean) => [...this.meteors.filter(({ called }) => called), ...this.rings].filter(({ x }) => x > 900 === right).length;
    return [on(false), on(true)];
  }

  protected override furnish({ extra }: DepthLayers, tone: Tone) {
    // On paper the lights are a wash of green tea.
    const source = tone === 'parchment' ? tinted(extra!, '112 150 132') : extra!;
    this.curtain = document.createElement('canvas');
    this.curtain.width = 1800 / grain;
    this.curtain.height = rows;
    this.curtain.getContext('2d')!.drawImage(source, 0, 0, this.curtain.width, rows);
    if (source instanceof HTMLCanvasElement) forget(source);
    this.star = round(24, '214 230 255', 3);
    this.puff = round(64, tone === 'parchment' ? '150 150 145' : '150 172 186', 1.2);
    for (const side of this.sides) {
      const canvas = this.lights[side.index];
      canvas.width = Math.ceil(side.span / this.layout.unit / grain) + 2;
      canvas.height = rows + 12;
      this.weave(side);
    }
  }

  protected override clear() {
    super.clear();
    forget(this.curtain, this.star, this.puff, ...this.lights);
  }

  protected override settle() {
    super.settle();
    this.meteors = [];
    this.rings = [];
  }

  protected override touch(x: number, y: number) {
    const { left, unit, originY } = this.layout;
    const side = this.sides[x < left ? 0 : 1];
    const [sx, sy] = [(x - side.from) / unit + side.start, (y - originY) / unit];
    if (sy < 470) {
      if (this.meteors.length < 3) this.meteors.push({ x: sx, y: sy, age: 0, slant: between(.34, .56) * (sx > 900 ? 1 : -1), far: between(170, 250), called: true });
    } else if (this.rings.length < 5) this.rings.push({ x: sx, y: Math.max(horizon + 90, sy), age: 0 });
  }

  protected advance(dt: number) {
    for (const meteor of this.meteors) meteor.age += dt / .95;
    this.meteors = this.meteors.filter(({ age }) => age < 1);
    for (const ring of this.rings) ring.age += dt / 3.4;
    this.rings = this.rings.filter(({ age }) => age < 1);
    // Now and then one falls by itself, but not beside a writer at work.
    if (!this.writing && (this.untilMeteor -= dt) < 0) {
      this.untilMeteor = between(24, 60);
      const right = Math.random() > .5;
      this.meteors.push({ x: right ? between(1300, 1700) : between(120, 480), y: between(40, 220), age: 0, slant: between(.3, .55) * (Math.random() > .5 ? 1 : -1), far: between(120, 200), called: false });
    }
    // The lights are slow, so each margin takes its turn.
    this.turn = this.turn ? 0 : 1;
    this.weave(this.sides[this.turn]);
  }

  /** The curtains, column by column. Each is the same light a moment earlier or later, so they sway along their folds. */
  private weave(side: Side) {
    const canvas = this.lights[side.index];
    if (!canvas.width || !this.curtain || side.span < 1) return;
    const pen = canvas.getContext('2d')!;
    const { unit, originY } = this.layout;
    const { time, curtain } = this;
    const towards = side.index ? -450 : 800; // The heart of the curtain hangs behind the manuscript, so each margin borrows from it
    pen.clearRect(0, 0, canvas.width, canvas.height);
    pen.globalCompositeOperation = 'lighter';
    for (let column = 0; column < canvas.width; column++) {
      const x = side.start + column * grain;
      const felt = this.near(side.from + column * grain * unit, Math.min(this.hand.y, originY + 520 * unit), 190);
      for (const fold of [0, 1]) {
        const at = (x + towards) / grain + drift(time * .045 + x * .0021, 11 + fold) * 13 + (fold ? 34 : 0);
        const lift = drift(time * .06 + x * .0034, 23 + fold) * 9 - (side.index ? 8 : 20);
        const tall = 1 + drift(time * .05 + x * .005, 31 + fold) * .16 + felt * .14;
        const rays = .68 + .32 * drift(time * .35 + x * .041, 47 + fold);
        const swell = .62 + .38 * drift(time * .08 + x * .0042, 59 + fold);
        pen.globalAlpha = Math.min(1, (fold ? .60 : 1) * rays * swell * (1 + felt * 1.1));
        const from = Math.max(0, Math.min(curtain.width - 1, at));
        pen.drawImage(curtain, from, 0, 1, rows, column, 6 + rows * (1 - tall) + lift, 1, rows * tall);
      }
    }
    pen.globalCompositeOperation = 'source-over';
  }

  protected within(pen: Pen, side: Side, depth: Depth) {
    const { unit } = this.layout;
    const { time } = this;
    const paper = this.tone === 'parchment';
    const at = (x: number, y: number) => this.spot(side, x, y, depth);
    if (depth === 0) this.sky(pen, side);
    else if (depth === 1) {
      this.fog(pen, side, 560, 150, 3.2, paper ? .7 : .34, 1, 0);
      this.fog(pen, side, 610, 120, -2.1, paper ? .55 : .26, 1, 400);
    } else if (depth === 2) {
      // Somebody is still awake.
      for (const [n, [x, y, size]] of panes.entries()) {
        const [sx, sy] = at(x, y);
        const flame = 1 + .10 * drift(time * 1.1, n + 3) + .06 * drift(time * 3.7, n + 9);
        this.shine(pen, sx, sy, size * 2.6 * unit, (paper ? .5 : .42) * flame);
        this.shine(pen, sx, sy, size * .9 * unit, (paper ? .4 : .22) * flame);
        if (n < 2) this.shine(pen, sx, sy + 190 * unit, size * 1.5 * unit, .16 * flame, 1.5);
      }
      const wind = windAt(time * .4);
      for (let n = 0; n < 9; n++) {
        const age = (time * .052 + n / 9) % 1;
        const [sx, sy] = at(chimney.x + (wind * 34 + drift(time * .12 + n * 2.1, 71) * 16) * age ** 1.4 + 22 * age, chimney.y - 170 * age ** .85);
        const size = (5 + 30 * age) * unit;
        pen.globalAlpha = (paper ? .34 : .26) * ease(age * 8) * (1 - age) ** 1.5;
        pen.drawImage(this.puff!, sx - size, sy - size, size * 2, size * 2);
      }
      pen.globalAlpha = 1;
      this.fog(pen, side, 700, 130, 4.6, paper ? .34 : .13, 2, 900);
    }
  }

  /** The northern lights, and the same lights in the lake, broken by its ripples. */
  private sky(pen: Pen, side: Side) {
    const { unit, originY } = this.layout;
    const { time } = this;
    const paper = this.tone === 'parchment';
    const lights = this.lights[side.index];
    const wide = lights.width * grain * unit;
    if (!paper) pen.globalCompositeOperation = 'lighter';
    pen.globalAlpha = paper ? .5 : .8;
    pen.drawImage(lights, 0, originY - 18 * unit, wide, lights.height * grain * unit);
    const step = 5;
    for (let y = horizon + 8; y < 1000; y += step) {
      const deep = (y - horizon) / 335;
      pen.globalAlpha = (paper ? .26 : .40) * ease(deep * 7) * (1 - deep * .35) * (.8 + .2 * drift(time * .8 + y * .31, 5));
      pen.drawImage(lights, 0, (2 * horizon - y) / grain + 6, lights.width, step / grain, drift(time * .5 + y * .13, 8) * (1 + deep * 5) * unit, originY + y * unit, wide, step * unit + .6);
    }
    pen.globalCompositeOperation = 'source-over';
    if (!paper) for (const { x, y, size, rate, seed } of stars) {
      const [sx, sy] = this.spot(side, x, y, 0);
      if (sx < -4 || sx > side.span + 4) continue;
      pen.globalAlpha = .30 + .55 * Math.max(0, .5 + drift(time * rate, seed) * .6 * this.living);
      pen.drawImage(this.star!, sx - size * 1.6, sy - size * 1.6, size * 3.2, size * 3.2);
    }
    pen.globalAlpha = 1;
    for (const meteor of this.meteors) this.streak(pen, side, meteor);
    for (const ring of this.rings) this.ring(pen, side, ring);
  }

  private streak(pen: Pen, side: Side, { x, y, age, slant, far }: Meteor) {
    const { unit } = this.layout;
    const head = ease(Math.min(1, age * 1.25)) * far;
    const tail = ease(Math.max(0, age * 1.25 - .25)) * far;
    const way = Math.sign(slant) || 1;
    const point = (along: number) => this.spot(side, x + along * way, y + along * Math.abs(slant), 0);
    const [from, to] = [point(tail), point(head)];
    const line = pen.createLinearGradient(...from, ...to);
    const color = this.tone === 'parchment' ? '92 108 112' : '226 240 255';
    line.addColorStop(0, `rgb(${color} / 0)`);
    line.addColorStop(1, `rgb(${color} / ${.95 * (1 - age) ** .6})`);
    Object.assign(pen, { strokeStyle: line, lineWidth: 1.7 * unit, lineCap: 'round' });
    pen.beginPath();
    pen.moveTo(...from);
    pen.lineTo(...to);
    pen.stroke();
  }

  private ring(pen: Pen, side: Side, { x, y, age }: Ring) {
    const { unit } = this.layout;
    const [sx, sy] = this.spot(side, x, y, 0);
    const near = .4 + (y - horizon) / 335;
    pen.strokeStyle = this.tone === 'parchment' ? 'rgb(92 108 112)' : 'rgb(190 235 225)';
    for (const late of [0, .16, .32]) {
      const part = age - late;
      if (part <= 0) continue;
      pen.globalAlpha = .5 * (1 - age) * ease(part * 9);
      pen.lineWidth = (1.5 - age) * unit;
      pen.beginPath();
      pen.ellipse(sx, sy, (8 + 96 * part) * near * unit, (2 + 21 * part) * near * unit, 0, 0, 6.3);
      pen.stroke();
    }
    pen.globalAlpha = 1;
  }
}
