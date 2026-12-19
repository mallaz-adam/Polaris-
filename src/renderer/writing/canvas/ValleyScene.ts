import { drift, ease } from './maple';
import { narrowest, PaintedScene, picture, type Measure, type Tone } from './PaintedScene';

type Layers = { valley: HTMLImageElement; guide: HTMLImageElement };
type Point = readonly [number, number];
type Fall = {
  x: number; y: number; width: number; height: number; image: ImageData;
  pixels: Int32Array; delay: Float32Array; lane: Uint8Array; rock: Float32Array; water: Float32Array;
};
type Lake = { x: number; y: number; width: number; height: number; image: ImageData; source: Uint8ClampedArray; depth: Float32Array; from: Int32Array; to: Int32Array };
type Side = { start: number; span: number; canvas: HTMLCanvasElement; veil: HTMLCanvasElement; haze?: HTMLCanvasElement; falls: Fall[]; lake?: Lake };

const painting = { width: 1080, height: 868 };
// The two waterfalls, traced from lip to foot in painting pixels.
const falls: readonly (readonly Point[])[] = [
  [[149, 206], [148.6, 232], [149, 250], [150.4, 264], [153.4, 277], [159, 293], [162.5, 307], [166, 318], [172, 333], [178.4, 350], [183.4, 361], [187, 370], [190, 378]],
  [[851, 342], [847.5, 347.5], [843.3, 370], [841.7, 390], [839, 400], [838, 420], [837.5, 437], [837, 453], [836.7, 464]],
];
const shore = { top: 590, bottom: 692, horizon: 556 };
const pace = .028; // Water this far away needs no more than about 30 drawings a second
const mistStep = .25;
const lanes = 3;

/** Traveling ripples: sideways frequency, depth frequency, speed and share. No two repeat together. */
const ripples = [[.021, 34, .83, .42], [-.034, 51, 1.13, .3], [.058, 79, 1.61, .18], [-.013, 23, .47, .34]] as const;

/**
 * A mountain lake on both sides of the manuscript. The painting itself never moves, except where
 * it is water: light travels down the two waterfalls and the lake's reflections loosen and settle.
 */
export class ValleyScene extends PaintedScene<Layers> {
  private readonly sides: readonly [Side, Side];
  private flow = Math.random() * 900;
  private mistAge = 0;
  private pending = 0;

  constructor(host: HTMLElement) {
    super(host);
    const side = (): Side => ({ start: 0, span: 0, canvas: document.createElement('canvas'), veil: document.createElement('canvas'), falls: [] });
    this.sides = [side(), side()];
    host.append(...this.surfaces());
  }

  protected surfaces() {
    return this.sides.flatMap(({ canvas, veil }) => [canvas, veil]);
  }

  protected async load(tone: Tone): Promise<Layers> {
    const [valley, guide] = await Promise.all([picture(`valley-${tone}`), picture('valley-guide')]);
    return { valley, guide };
  }

  override inspect() {
    return { ...super.inspect(), flow: this.flow, water: this.sides.map(({ falls, lake }) => [falls.length, lake ? lake.width : 0]) };
  }

  /** The painted water of one side as rectangles on its canvas, for the review checks. */
  regions(side: 0 | 1) {
    const { falls, lake } = this.sides[side];
    return [...falls, ...lake ? [lake] : []].map(({ x, y, width, height }) => ({ x, y, width, height }));
  }

  protected override clear() {
    for (const side of this.sides) Object.assign(side, { falls: [], lake: undefined, haze: undefined });
  }

  protected paint({ width, height, left, right, ratio }: Measure, { valley, guide }: Layers, tone: Tone) {
    const far = width - right;
    // Anchored to the foot of the window, so the shore stays grounded at any height.
    const unit = Math.max(height * 1.06 / painting.height, Math.max(left, far) / 520);
    const top = height - 852 * unit;
    this.layout = { width, height, left, right, unit, ratio, originX: 0, originY: top };
    const room = far / unit;
    const starts = [Math.max(6, 285 - left / unit), Math.min(738, painting.width - 6 - room)];
    this.sides.forEach((side, index) => {
      const span = index ? far : left;
      const { canvas, veil } = side;
      side.start = starts[index]!;
      side.span = span;
      side.falls = [];
      side.lake = undefined;
      side.haze = undefined;
      const shown = span >= narrowest;
      for (const surface of [canvas, veil]) {
        surface.width = shown ? Math.round(span * ratio) : 0;
        surface.height = shown ? Math.round(height * ratio) : 0;
        surface.style.width = `${shown ? span : 0}px`;
        surface.style.height = `${height}px`;
        surface.style.left = `${index ? right : 0}px`;
      }
      if (shown) this.paintSide(side, index === 1, valley, guide, tone);
    });
    this.drawMist();
    this.draw();
  }

  private paintSide(side: Side, mirrored: boolean, valley: HTMLImageElement, guide: HTMLImageElement, tone: Tone) {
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
      return { sheet, pen, pixels: pen.getImageData(0, 0, width, height) };
    };
    const { pixels } = copy(valley);
    const guided = copy(guide);
    const { data } = pixels;
    const marks = guided.pixels.data;
    const limit = span / unit;
    // A narrow margin gives less of itself to the fade, so the lake is not lost in it.
    const share = Math.min(1, Math.max(.5, limit / 360));

    // The painting lets go of the page stroke by stroke: light reaches farthest, shadow sinks into the paper first.
    for (let y = 0, i = 0; y < height; y++) {
      const lid = (y / ratio - 62) / unit;
      for (let x = 0; x < width; x++, i += 4) {
        const across = x / scale;
        const inner = mirrored ? across : limit - across;
        const need = marks[i]! / 2;
        const alpha = ease((inner - 3 - need * Math.sqrt(share)) / (92 * share)) * ease((lid - need * 1.3) / 120);
        data[i + 3] = data[i + 3]! * alpha;
        // Mist lies only between the distant ridges, and only where there is painting beneath it.
        marks[i + 3] = marks[i + 1]! * alpha;
      }
    }
    canvas.getContext('2d')!.putImageData(pixels, 0, 0);

    const place = ([x, y]: Point): Point => [(x - start) * scale, (originY + y * unit) * ratio];
    const fall = this.traceFall(falls[mirrored ? 1 : 0]!.map(place), pixels, marks, scale);
    if (fall) side.falls.push(fall);
    side.lake = this.findLake(pixels, marks, scale);

    const pen = guided.pen;
    pen.putImageData(guided.pixels, 0, 0);
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.globalCompositeOperation = 'source-in';
    pen.fillStyle = tone === 'midnight' ? 'rgb(150 160 164)' : 'rgb(238 233 221)';
    pen.fillRect(0, 0, width, height);
    side.haze = guided.sheet;
  }

  /** Separates a painted waterfall from the rock behind it, and measures how long water takes to reach each pixel. */
  private traceFall(path: Point[], pixels: ImageData, marks: Uint8ClampedArray, scale: number): Fall | undefined {
    const reach = 4.6 * scale;
    const x = Math.max(0, Math.floor(Math.min(...path.map((p) => p[0])) - reach));
    const y = Math.max(0, Math.floor(path[0]![1]));
    const width = Math.min(pixels.width, Math.ceil(Math.max(...path.map((p) => p[0])) + reach)) - x;
    const height = Math.min(pixels.height, Math.ceil(path.at(-1)![1])) - y;
    if (width <= 0 || height <= 0) return undefined;
    const found: number[] = [];
    const delay: number[] = [];
    const lane: number[] = [];
    const rock: number[] = [];
    const water: number[] = [];
    const image = new ImageData(width, height);
    for (let row = 0; row < height; row++) image.data.set(pixels.data.subarray(((y + row) * pixels.width + x) * 4, ((y + row) * pixels.width + x + width) * 4), row * width * 4);
    const length = path.at(-1)![1] - path[0]![1];
    let segment = 0;
    for (let row = 0; row < height; row++) {
      while (segment < path.length - 2 && path[segment + 1]![1] < y + row) segment++;
      const [ax, ay] = path[segment]!;
      const [bx, by] = path[segment + 1]!;
      const center = ax + (bx - ax) * Math.min(1, Math.max(0, (y + row - ay) / (by - ay)));
      const read = (at: number, channel: number) => pixels.data[((y + row) * pixels.width + Math.min(pixels.width - 1, Math.max(0, Math.round(at)))) * 4 + channel]!;
      for (let column = Math.max(0, Math.floor(center - reach - x)); column < Math.min(width, center + reach - x); column++) {
        const offset = (x + column - center) / reach;
        const i = row * width + column;
        const inside = marks[((y + row) * pixels.width + x + column) * 4 + 2]! / 255 * ease((1 - Math.abs(offset)) / .3);
        if (inside < .02) continue;
        const mix = (offset + 1) / 2;
        found.push(i);
        // Falling water gathers speed, so each stroke of light stretches as it descends.
        delay.push(5.4 * (Math.sqrt(1 + 3 * row / length) - 1));
        lane.push(Math.min(lanes - 1, Math.floor(mix * lanes)));
        for (let channel = 0; channel < 3; channel++) {
          const behind = read(center - reach, channel) * (1 - mix) + read(center + reach, channel) * mix;
          rock.push(image.data[i * 4 + channel]!);
          water.push(Math.max(0, image.data[i * 4 + channel]! - behind) * inside);
        }
      }
    }
    return { x, y, width, height, image, pixels: Int32Array.from(found), delay: Float32Array.from(delay), lane: Uint8Array.from(lane), rock: Float32Array.from(rock), water: Float32Array.from(water) };
  }

  private findLake(pixels: ImageData, marks: Uint8ClampedArray, scale: number): Lake | undefined {
    const { ratio, originY, unit } = this.layout;
    const top = Math.round((originY + shore.top * unit) * ratio);
    const bottom = Math.min(pixels.height, Math.round((originY + shore.bottom * unit) * ratio));
    let from = pixels.width;
    let to = 0;
    for (let y = top; y < bottom; y++) for (let x = 0; x < pixels.width; x++) {
      const i = (y * pixels.width + x) * 4;
      if (marks[i + 2]! > 5 && pixels.data[i + 3]! > 2) { from = Math.min(from, x); to = Math.max(to, x + 1); }
    }
    if (to - from < 20 * scale) return undefined;
    const width = to - from;
    const height = bottom - top;
    const image = new ImageData(width, height);
    const depth = new Float32Array(width * height);
    const begins = new Int32Array(height);
    const ends = new Int32Array(height);
    for (let row = 0; row < height; row++) {
      const line = ((top + row) * pixels.width + from) * 4;
      image.data.set(pixels.data.subarray(line, line + width * 4), row * width * 4);
      for (let x = 0; x < width; x++) {
        const inside = marks[line + x * 4 + 2]! / 255;
        if (inside < .02) continue;
        depth[row * width + x] = inside;
        if (!ends[row]) begins[row] = x;
        ends[row] = x + 1;
      }
    }
    return { x: from, y: top, width, height, image, source: image.data.slice(), depth, from: begins, to: ends };
  }

  protected move(elapsed: number) {
    const living = this.mode === 'living';
    if (!living) return false;
    this.pending += elapsed;
    this.mistAge += elapsed;
    if (this.pending < pace) return true;
    // Water never stops, but it runs more quietly beside a writer. Lost time is never made up in a rush.
    this.flow += Math.min(.1, this.pending) * (.62 + .38 * this.activity);
    this.pending = 0;
    if (this.mistAge >= mistStep) this.drawMist();
    this.draw();
    return true;
  }

  protected draw() {
    const strength = .5 + .5 * this.activity;
    for (const { canvas, falls, lake } of this.sides) {
      if (!canvas.width) continue;
      const pen = canvas.getContext('2d')!;
      for (const fall of falls) {
        this.drawFall(fall, strength);
        pen.putImageData(fall.image, fall.x, fall.y);
      }
      if (lake) {
        this.drawLake(lake, strength);
        pen.putImageData(lake.image, lake.x, lake.y);
      }
    }
  }

  /** Brightens and thins the painted water itself. Where the painter left bare rock, nothing appears. */
  private drawFall({ image: { data }, pixels, delay, lane, rock, water }: Fall, strength: number) {
    const steps = 160;
    const light = new Float32Array((steps + 1) * lanes);
    for (let row = 0; row <= steps; row++) for (let side = 0; side < lanes; side++) {
      const moment = this.flow - row / steps * 5.4 + side * .13;
      light[row * lanes + side] = strength * (drift(moment * 2.3, 11) * .52 + drift(moment * 5.1, 47 + side * 9) * .4 + drift(this.flow * .21, 5) * .1);
    }
    for (let n = 0; n < pixels.length; n++) {
      const at = delay[n]! / 5.4 * steps;
      const low = Math.min(steps - 1, Math.floor(at));
      const a = light[low * lanes + lane[n]!]!;
      const change = .14 + a + (light[(low + 1) * lanes + lane[n]!]! - a) * (at - low);
      const i = pixels[n]! * 4;
      for (let channel = 0; channel < 3; channel++) data[i + channel] = rock[n * 3 + channel]! + water[n * 3 + channel]! * change;
    }
  }

  /** Each pixel of the lake looks at the painted reflection through a slope that travels over the surface. */
  private drawLake({ image: { data }, source, depth, from, to, width, height, x: left, y: top }: Lake, strength: number) {
    const { unit, ratio, originY } = this.layout;
    const scale = unit * ratio;
    const t = this.flow;
    const [w0, w1, w2, w3] = ripples.map((ripple) => ripple[3]) as [number, number, number, number];
    const turns = ripples.map(([across]) => across * 1.6 / scale);
    const [dc0, dc1, dc2, dc3] = turns.map(Math.cos) as [number, number, number, number];
    const [ds0, ds1, ds2, ds3] = turns.map(Math.sin) as [number, number, number, number];
    const phases = [0, 0, 0, 0] as [number, number, number, number];
    for (let row = 0; row < height; row++) {
      if (!to[row]) continue;
      const first = from[row]!;
      // Ripples crowd together toward the far shore, as they do on real water.
      const distance = ((top + row) / ratio - originY) / unit - shore.horizon;
      const near = Math.min(1, distance / 130);
      const calm = strength * (.72 + .28 * drift(distance / 19 + t * .06, 61));
      for (let n = 0; n < 4; n++) {
        const [, along, speed] = ripples[n]!;
        phases[n] = along * 130 / distance + turns[n]! * (left + first) - speed * t + drift(t * .11 + distance * .02, n * 7) * 1.4;
      }
      // Plain local numbers: this loop visits every pixel of water, thirty times a second.
      let s0 = Math.sin(phases[0]), s1 = Math.sin(phases[1]), s2 = Math.sin(phases[2]), s3 = Math.sin(phases[3]);
      let c0 = Math.cos(phases[0]), c1 = Math.cos(phases[1]), c2 = Math.cos(phases[2]), c3 = Math.cos(phases[3]);
      const swayX = 3 * scale * near * calm;
      const swayY = 3.6 * scale * near * calm;
      const line = row * width;
      for (let x = first, end = to[row]!; x < end; x++) {
        const slope = s0 * w0 + s1 * w1 + s2 * w2 + s3 * w3;
        const lean = c0 * w0 + c1 * w1 + c2 * w2 + c3 * w3;
        let next = s0 * dc0 + c0 * ds0; c0 = c0 * dc0 - s0 * ds0; s0 = next;
        next = s1 * dc1 + c1 * ds1; c1 = c1 * dc1 - s1 * ds1; s1 = next;
        next = s2 * dc2 + c2 * ds2; c2 = c2 * dc2 - s2 * ds2; s2 = next;
        next = s3 * dc3 + c3 * ds3; c3 = c3 * dc3 - s3 * ds3; s3 = next;
        const inside = depth[line + x]!;
        if (inside === 0) continue;
        const i = (line + x) * 4;
        const fromX = Math.min(width - 1.01, Math.max(0, x + lean * swayX * inside));
        const fromY = Math.min(height - 1.01, Math.max(0, row + slope * swayY * inside));
        const column = fromX | 0;
        const level = fromY | 0;
        const u = fromX - column;
        const v = fromY - level;
        const cell = level * width + column;
        const a = cell * 4;
        const b = a + width * 4;
        // Never let the bank or a branch smear into the water.
        const same = Math.min(depth[cell]!, depth[cell + 1]!, depth[cell + width]!) * inside;
        const light = 1 + (slope * .13 + (lean > .5 ? (lean - .5) * .3 : 0)) * calm * inside;
        const p = (1 - u) * (1 - v) * same;
        const q = u * (1 - v) * same;
        const r = (1 - u) * v * same;
        const s = u * v * same;
        const rest = 1 - same;
        data[i] = (source[i]! * rest + source[a]! * p + source[a + 4]! * q + source[b]! * r + source[b + 4]! * s) * light;
        data[i + 1] = (source[i + 1]! * rest + source[a + 1]! * p + source[a + 5]! * q + source[b + 1]! * r + source[b + 5]! * s) * light;
        data[i + 2] = (source[i + 2]! * rest + source[a + 2]! * p + source[a + 6]! * q + source[b + 2]! * r + source[b + 6]! * s) * light;
      }
    }
  }

  /** Thin cloud wandering between the distant ridges. The mountains never move. */
  private drawMist() {
    this.mistAge = 0;
    const { unit, ratio, originY } = this.layout;
    this.sides.forEach(({ veil, haze, start }, side) => {
      if (!haze) return;
      const pen = veil.getContext('2d')!;
      pen.setTransform(1, 0, 0, 1, 0, 0);
      pen.globalCompositeOperation = 'source-over';
      pen.clearRect(0, 0, veil.width, veil.height);
      for (let i = 0; i < 4; i++) {
        const seed = side * 30 + i * 4;
        const x = (side ? 770 + i * 70 : 110 + i * 75) + drift(this.air / 48, seed + 1) * 60;
        const y = (side ? 275 + i % 2 * 50 : 150 + i % 3 * 55) + drift(this.air / 67, seed + 2) * 12;
        const density = .3 * (.65 + drift(this.air / 55, seed) * .35);
        const scale = unit * ratio;
        pen.setTransform(scale, 0, 0, scale * .34, (x - start) * scale, (originY + y * unit) * ratio);
        const bank = pen.createRadialGradient(0, 0, 0, 0, 0, 95);
        for (let j = 0; j <= 5; j++) bank.addColorStop(j / 5, `rgb(0 0 0 / ${density * ease(1 - j / 5)})`);
        pen.fillStyle = bank;
        pen.fillRect(-95, -95, 190, 190);
      }
      pen.setTransform(1, 0, 0, 1, 0, 0);
      pen.globalCompositeOperation = 'source-in';
      pen.drawImage(haze, 0, 0);
    });
  }
}
