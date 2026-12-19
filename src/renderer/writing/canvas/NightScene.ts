import { drift, ease } from './maple';
import { narrowest, PaintedScene, picture, type Measure, type Tone } from './PaintedScene';

type Layers = { night: HTMLImageElement; guide: HTMLImageElement };
/** One moving part of the painting. Depth says how freely each pixel may move, and is zero wherever something stands still. */
type Region = { pool: boolean; waves: Float32Array[]; y: number; width: number; height: number; image: ImageData; source: Uint8ClampedArray; depth: Float32Array; from: Int32Array; to: Int32Array };
type Star = { x: number; y: number; size: number; light: number; rate: number; seed: number };
type Side = { start: number; span: number; canvas: HTMLCanvasElement; heavens: HTMLCanvasElement; sky?: Region; waters: Region[]; stars: Star[] };

const painting = { width: 1000, height: 750 };
const moon = { x: 588, y: 336 };
/** Each water's first and last painted row, and the horizon its ripples crowd toward. */
const waters = [{ top: 400, bottom: 606, horizon: 388 }, { top: 626, bottom: 746, horizon: 596 }] as const;
const skyBottom = 392;
const pace = .028; // Still water needs no more than about 30 drawings a second
const bands = 12; // The sky moves far too slowly to need drawing at once. Each drawing renews one band of it.
const cell = 32;

/** Sideways frequency, depth frequency, speed and share of each ripple. No two repeat together. */
const ripples = [[.019, 31, .71, .42], [-.031, 47, .97, .32], [.052, 73, 1.37, .26]] as const;

/** A few quiet stars in the open sky, always in the same places. The moon's own light hides those near it. */
const stars: readonly Star[] = Array.from({ length: 170 }, (_, n) => {
  const chance = (of: number) => drift(n, of) / 2 + .5;
  return { x: chance(3) * painting.width, y: 18 + chance(17) * 260, size: 2.6 + chance(29) ** 3 * 2.6, light: .3 + chance(41) * .4, rate: .07 + chance(53) * .13, seed: n + 200 };
}).filter(({ x, y }) => Math.hypot(x - moon.x, y - moon.y) > 150);

/**
 * A moonlit lake beside a ruined abbey. The moon, the stones and the trees never move.
 * Painted cloud wanders by fractions of a pixel, each star keeps its own time, and the water carries the moon's reflection.
 */
export class NightScene extends PaintedScene<Layers> {
  private readonly sides: readonly [Side, Side];
  private time = Math.random() * 900;
  private pending = 0;
  private band = 0;
  private star?: HTMLCanvasElement;

  constructor(host: HTMLElement) {
    super(host);
    const side = (): Side => ({ start: 0, span: 0, canvas: document.createElement('canvas'), heavens: document.createElement('canvas'), waters: [], stars: [] });
    this.sides = [side(), side()];
    host.append(...this.surfaces());
  }

  protected surfaces() {
    return this.sides.flatMap(({ canvas, heavens }) => [canvas, heavens]);
  }

  protected async load(tone: Tone): Promise<Layers> {
    const [night, guide] = await Promise.all([picture(`night-${tone}`), picture('night-guide')]);
    return { night, guide };
  }

  override inspect() {
    return { ...super.inspect(), time: this.time, stars: this.sides.map((side) => side.stars.length), waters: this.sides.map((side) => side.waters.length) };
  }

  protected override clear() {
    for (const side of this.sides) Object.assign(side, { sky: undefined, waters: [], stars: [] });
  }

  protected paint({ width, height, left, right, ratio }: Measure, { night, guide }: Layers, tone: Tone) {
    const far = width - right;
    // Anchored to the foot of the window, so the shore stays grounded at any height.
    const unit = Math.max(height * 1.04 / painting.height, Math.max(left, far) / 440);
    this.layout = { width, height, left, right, unit, ratio, originX: 0, originY: height - 742 * unit };
    this.sides.forEach((side, index) => {
      const span = side.span = index ? far : left;
      // The abbey stands on the left. On the right the moon itself stays in view, with the castle beyond it where there is room.
      side.start = index ? Math.min(470, painting.width - 4 - span / unit) : Math.max(4, 330 - span / unit);
      Object.assign(side, { sky: undefined, waters: [], stars: [] });
      const shown = span >= narrowest;
      for (const surface of [side.canvas, side.heavens]) {
        surface.width = shown ? Math.round(span * ratio) : 0;
        surface.height = shown ? Math.round(height * ratio) : 0;
        surface.style.width = `${shown ? span : 0}px`;
        surface.style.height = `${height}px`;
        surface.style.left = `${index ? right : 0}px`;
      }
      if (shown) this.paintSide(side, index === 1, night, guide, tone);
    });
    this.star = glimmer(tone);
    this.draw();
  }

  private paintSide(side: Side, mirrored: boolean, night: HTMLImageElement, guide: HTMLImageElement, tone: Tone) {
    const { unit, ratio, originY } = this.layout;
    const { canvas, span, start } = side;
    const { width, height } = canvas;
    const scale = unit * ratio;
    const copy = (image: HTMLImageElement) => {
      const sheet = document.createElement('canvas');
      sheet.width = width;
      sheet.height = height;
      const pen = sheet.getContext('2d', { willReadFrequently: true })!;
      pen.imageSmoothingQuality = 'high';
      pen.setTransform(scale, 0, 0, scale, -start * scale, originY * ratio);
      pen.drawImage(image, 0, 0);
      return pen.getImageData(0, 0, width, height);
    };
    const pixels = copy(night);
    const marks = copy(guide).data;
    const { data } = pixels;
    const limit = span / unit;
    const share = Math.min(1, Math.max(.5, limit / 360));

    // The painting lets go of the page stroke by stroke, moonlit paint last.
    for (let y = 0, i = 0; y < height; y++) {
      const lid = (y / ratio - 62) / unit;
      for (let x = 0; x < width; x++, i += 4) {
        const inner = mirrored ? x / scale : limit - x / scale;
        const need = marks[i]! / 2;
        data[i + 3] = data[i + 3]! * ease((inner - 3 - need * Math.sqrt(share)) / (92 * share)) * ease((lid - need * 1.3) / 120);
      }
    }
    canvas.getContext('2d')!.putImageData(pixels, 0, 0);

    const row = (painted: number) => Math.min(height, Math.max(0, Math.round((originY + painted * unit) * ratio)));
    // At the window's own edge there is no paint beyond to borrow, so movement dies away before it.
    const rim = (x: number) => ease((mirrored ? width - 1 - x : x) / (30 * scale));
    side.sky = region(pixels, marks, 1, 0, row(skyBottom), rim);
    side.waters = waters.flatMap(({ top, bottom }, index) => {
      const water = region(pixels, marks, 2, row(top), row(bottom), rim);
      if (!water) return [];
      water.pool = index === 1;
      water.waves = ripples.flatMap(([across]) => [Math.sin, Math.cos].map((turn) => Float32Array.from({ length: width }, (_, x) => turn(across * x / scale))));
      return [water];
    });
    // On pale paper a star would only be a speck.
    side.stars = tone === 'parchment' ? [] : stars.flatMap((star) => {
      const x = Math.round((star.x - start) * scale);
      const y = Math.round((originY + star.y * unit) * ratio);
      if (x < 3 || y < 3 || x >= width - 3 || y >= height - 3) return [];
      const i = (y * width + x) * 4;
      const open = marks[i + 1]! / 255 * (data[i + 3]! / 255) * ease((.5 - data[i]! / 255) / .25);
      return open > .15 ? [{ ...star, x: x / ratio, y: y / ratio, light: star.light * open }] : [];
    });
  }

  protected move(elapsed: number) {
    if (this.mode !== 'living') return false;
    this.pending += elapsed;
    if (this.pending < pace) return true;
    // Night never stops, but it passes more quietly beside a writer. Lost time is never made up in a rush.
    this.time += Math.min(.1, this.pending) * (.62 + .38 * this.activity);
    this.pending = 0;
    this.render(this.band++);
    return true;
  }

  protected draw() {
    this.render();
  }

  /** Draws everything, or only this drawing's share: one band of the sky, and either the lake or one of the dark pools. */
  private render(turn?: number) {
    const band = turn === undefined ? undefined : turn % bands;
    const pools = this.sides.flatMap((side) => side.waters.filter((water) => water.pool));
    const due = (water: Region) => turn === undefined || (water.pool ? turn % 2 === 1 && water === pools[(turn >> 1) % pools.length] : turn % 2 === 0);
    for (const { canvas, sky, waters: lakes } of this.sides) {
      if (!canvas.width) continue;
      const pen = canvas.getContext('2d')!;
      if (sky) {
        const first = band === undefined ? 0 : Math.floor(sky.height * band / bands);
        const last = band === undefined ? sky.height : Math.floor(sky.height * (band + 1) / bands);
        this.drawSky(sky, first, last);
        pen.putImageData(sky.image, 0, sky.y, 0, first, sky.width, last - first);
      }
      for (const lake of lakes) {
        if (!due(lake)) continue;
        this.drawWater(lake);
        pen.putImageData(lake.image, 0, lake.y);
      }
    }
    if (!band || band === bands / 2) this.drawStars();
  }

  /** Painted cloud leans and gathers over minutes. Neighboring strokes move together, so the brushwork holds. */
  private drawSky({ image: { data }, source, depth, from, to, width, height }: Region, first: number, last: number) {
    const { unit, ratio, originY } = this.layout;
    const scale = unit * ratio;
    const t = this.time;
    const side = this.sides[0].sky?.source === source ? this.sides[0] : this.sides[1];
    const swayA = t / 23 + drift(t / 41, 5) * 1.5;
    const swayB = t / 31 + drift(t / 53, 9) * 1.5;
    const breath = t / 17 + drift(t / 29, 13) * 1.2;
    const columns = Math.ceil(width / cell) + 2;
    const shiftX = new Float32Array(columns);
    const shiftY = new Float32Array(columns);
    const shade = new Float32Array(columns);
    const dusk = this.tone === 'parchment' ? 0 : 1; // Pale paper is already the light
    for (let row = first; row < last; row++) {
      if (!to[row]) continue;
      const v = (row / ratio - originY) / unit;
      for (let n = 0; n < columns; n++) {
        const u = side.start + n * cell / scale;
        shiftX[n] = scale * (13 * Math.sin(u * .0085 + v * .013 - swayA) + 5 * Math.sin(u * -.015 + v * .021 + swayB));
        shiftY[n] = scale * 4 * Math.sin(u * .012 - v * .009 - swayB);
        shade[n] = 1 + dusk * (.1 * Math.sin(u * .013 + v * .016 - breath) + .05 * Math.sin(u * -.024 + v * .011 + swayA * 1.3));
      }
      const line = row * width;
      for (let x = from[row]!, end = to[row]!; x < end; x++) {
        const inside = depth[line + x]!;
        if (inside === 0) continue;
        const n = x / cell | 0;
        const part = x / cell - n;
        const fromX = Math.min(width - 1.01, Math.max(0, x + (shiftX[n]! + (shiftX[n + 1]! - shiftX[n]!) * part) * inside));
        const fromY = Math.min(height - 1.01, Math.max(0, row + (shiftY[n]! + (shiftY[n + 1]! - shiftY[n]!) * part) * inside));
        const light = 1 + (shade[n]! + (shade[n + 1]! - shade[n]!) * part - 1) * inside;
        const column = fromX | 0;
        const level = fromY | 0;
        const p = fromX - column;
        const q = fromY - level;
        const at = level * width + column;
        // Never let a leaf or a stone smear into the sky.
        const same = Math.min(depth[at]!, depth[at + 1]!, depth[at + width]!) * inside;
        const a = (1 - p) * (1 - q) * same, b = p * (1 - q) * same, c = (1 - p) * q * same, d = p * q * same;
        const i = (line + x) * 4;
        const j = at * 4;
        const k = j + width * 4;
        const rest = 1 - same;
        data[i] = (source[i]! * rest + source[j]! * a + source[j + 4]! * b + source[k]! * c + source[k + 4]! * d) * light;
        data[i + 1] = (source[i + 1]! * rest + source[j + 1]! * a + source[j + 5]! * b + source[k + 1]! * c + source[k + 5]! * d) * light;
        data[i + 2] = (source[i + 2]! * rest + source[j + 2]! * a + source[j + 6]! * b + source[k + 2]! * c + source[k + 6]! * d) * light;
      }
    }
  }

  /** Reflections only slip sideways along their own row, as they do on water with hardly any wind. */
  private drawWater({ pool, waves, y: top, image: { data }, source, depth, from, to, width, height }: Region) {
    const { unit, ratio, originY } = this.layout;
    const scale = unit * ratio;
    const t = this.time;
    const strength = .5 + .5 * this.activity;
    const glint = this.tone === 'parchment' ? .03 : .13;
    const [s0, c0, s1, c1, s2, c2] = waves as [Float32Array, Float32Array, Float32Array, Float32Array, Float32Array, Float32Array];
    const { horizon } = waters[pool ? 1 : 0];
    for (let row = 0; row < height; row++) {
      if (!to[row]) continue;
      const v = ((top + row) / ratio - originY) / unit;
      const distance = v - horizon;
      const near = Math.min(1, distance / 110);
      const calm = strength * (.74 + .26 * drift(distance / 17 + t * .05, 61));
      const turn = ripples.map(([, along, speed, share], n) => {
        const far = distance + 40;
        // Ripples too fine for the screen fade out instead of turning into stripes.
        const seen = share * Math.min(1, .8 * far * far * scale / (along * 120));
        const phase = along * 120 / far - speed * t + drift(t * .1 + distance * .02, n * 7 + 3) * 1.4;
        return [Math.sin(phase) * seen, Math.cos(phase) * seen] as const;
      });
      const [[p0, q0], [p1, q1], [p2, q2]] = turn as [readonly [number, number], readonly [number, number], readonly [number, number]];
      const sway = 4.6 * scale * (.25 + .75 * near) * calm;
      const line = row * width;
      for (let x = from[row]!, end = to[row]!; x < end; x++) {
        const inside = depth[line + x]!;
        if (inside === 0) continue;
        const slope = s0[x]! * q0 + c0[x]! * p0 + s1[x]! * q1 + c1[x]! * p1 + s2[x]! * q2 + c2[x]! * p2;
        const fromX = Math.min(width - 1.01, Math.max(0, x + slope * sway * inside));
        const column = fromX | 0;
        const part = fromX - column;
        const same = Math.min(depth[line + column]!, depth[line + column + 1]!) * inside;
        const light = 1 + slope * glint * calm * inside;
        const a = (1 - part) * same, b = part * same, rest = 1 - same;
        const i = (line + x) * 4;
        const j = (line + column) * 4;
        data[i] = (source[i]! * rest + source[j]! * a + source[j + 4]! * b) * light;
        data[i + 1] = (source[i + 1]! * rest + source[j + 1]! * a + source[j + 5]! * b) * light;
        data[i + 2] = (source[i + 2]! * rest + source[j + 2]! * a + source[j + 6]! * b) * light;
      }
    }
  }

  /** Every star brightens and dims by itself over many seconds, and never goes out. */
  private drawStars() {
    const { ratio } = this.layout;
    for (const { heavens, stars: seen } of this.sides) {
      if (!heavens.width) continue;
      const pen = heavens.getContext('2d')!;
      pen.setTransform(1, 0, 0, 1, 0, 0);
      pen.clearRect(0, 0, heavens.width, heavens.height);
      pen.setTransform(ratio, 0, 0, ratio, 0, 0);
      for (const { x, y, size, light, rate, seed } of seen) {
        pen.globalAlpha = light * (1 + .42 * drift(this.time * rate, seed) + .1 * drift(this.time * rate * 3.7, seed + 90));
        pen.drawImage(this.star!, x - size / 2, y - size / 2, size, size);
      }
    }
  }
}

/** Lifts one moving part out of the finished painting. */
function region(pixels: ImageData, marks: Uint8ClampedArray, channel: number, top: number, bottom: number, rim: (x: number) => number): Region | undefined {
  const { width } = pixels;
  const height = bottom - top;
  if (height < 4) return undefined;
  const image = new ImageData(pixels.data.slice(top * width * 4, bottom * width * 4), width, height);
  const depth = new Float32Array(width * height);
  const from = new Int32Array(height);
  const to = new Int32Array(height);
  const free = Float32Array.from({ length: width }, (_, x) => rim(x));
  let found = 0;
  for (let i = 0; i < depth.length; i++) {
    const inside = marks[(top * width + i) * 4 + channel]! / 255 * free[i % width]!;
    if (inside < .02 || image.data[i * 4 + 3]! < 3) continue;
    depth[i] = inside;
    const row = Math.floor(i / width);
    if (!to[row]) from[row] = i % width;
    to[row] = i % width + 1;
    found++;
  }
  return found > 200 ? { pool: false, waves: [], y: top, width, height, image, source: image.data.slice(), depth, from, to } : undefined;
}

/** A small dab of pale paint rather than a glow. */
function glimmer(tone: Tone) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 10;
  const pen = canvas.getContext('2d')!;
  const dab = pen.createRadialGradient(5, 5, 0, 5, 5, 5);
  const color = tone === 'midnight' ? '226 222 205' : '120 124 136';
  for (let j = 0; j <= 5; j++) dab.addColorStop(.2 + .8 * j / 5, `rgb(${color} / ${ease(1 - j / 5)})`);
  pen.fillStyle = dab;
  pen.fillRect(0, 0, 10, 10);
  return canvas;
}
