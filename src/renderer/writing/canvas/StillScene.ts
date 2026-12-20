import { drift, ease } from './maple';
import { forget, narrowest, PaintedScene, picture, remains, type Measure, type Tone } from './PaintedScene';

type Layers = { painting: ImageBitmap; guide: ImageBitmap; clouds: ImageBitmap; pool: ImageBitmap };
/** A ring on the water, in the painting's own pixels. */
type Ring = { x: number; y: number; age: number; force: number };
/** A small light that keeps its own time: a star, or a lamp the painter lit. */
export type Light = { x: number; y: number; size: number; light: number; rate: number; seed: number; color?: string };
/** What one painting needs. Positions are in the painting's own pixels. */
export type Place = {
  name: string; // Its layers are `name-midnight`, `name-parchment` and `name-guide`
  width: number; height: number;
  foot: number; // The painted row that rests on the foot of the window
  start: (span: number, right: boolean) => number; // The first painted column each side shows
  ribbons: readonly { y: number; size: number; speed: number; light: number }[];
  shore: number; // Cloud or mist moves above this row, light on water below it
  water: { top: number; bottom: number; horizon: number };
  lift: Record<Tone, readonly number[]>; // How much paler cloud is than the sky behind it
  lights: (tone: Tone, unit: number) => readonly Light[];
  sway: readonly [number, number]; // How far a light varies, slowly and quickly
  inSky?: boolean; // Lights show only in dark open sky
  color: string;
};
type Side = {
  start: number; span: number; stars: Light[];
  canvas: HTMLCanvasElement; // The painting. Painted once for each size, then never touched
  air: HTMLCanvasElement; // Everything that moves
  pool?: HTMLCanvasElement; // Open water, where a ring may be seen. Half size is enough for something so soft
  lit?: HTMLCanvasElement; // The colors cloud and water take on, already cut to where they may appear
};

const pace = .064; // Nothing here is quick enough to need more than about 15 drawings a second
const stroke = { high: 2, fine: 3 };

/**
 * A painting seen as if through a window: it is completely still.
 * On a separate layer above it, thin cloud or mist drifts, small lights keep their own time and light touches the water.
 */
export abstract class StillScene extends PaintedScene<Layers> {
  private readonly sides: readonly [Side, Side];
  private time = Math.random() * 900;
  private pending = 0;
  private readonly dabs = new Map<string, HTMLCanvasElement>();
  private readonly glints = document.createElement('canvas');
  private readonly rings: Ring[] = [];
  private readonly ringed = document.createElement('canvas');
  private surge = 0; // Every light answers a touch, then settles
  private meteor?: { x: number; y: number; age: number; toward: number };
  private meteorAt = -Infinity;

  constructor(host: HTMLElement, private readonly place: Place) {
    super(host);
    const side = (): Side => ({ start: 0, span: 0, canvas: document.createElement('canvas'), air: document.createElement('canvas'), stars: [] });
    this.sides = [side(), side()];
    host.append(...this.surfaces());
  }

  protected surfaces() {
    return this.sides.flatMap(({ canvas, air }) => [canvas, air]);
  }

  protected async load(tone: Tone): Promise<Layers> {
    const { name } = this.place;
    // Every place shares one ribbon of cloud.
    const [painting, guide, clouds, pool] = await Promise.all([picture(`${name}-${tone}`), picture(`${name}-guide`), picture('night-clouds'), picture(`${name}-pool`)]);
    return { painting, guide, clouds, pool };
  }

  override inspect() {
    return { ...super.inspect(), time: this.time, rings: this.rings.length, surge: this.surge, stars: this.sides.map((side) => side.stars.length) };
  }

  protected override clear() {
    for (const side of this.sides) {
      forget(side.lit, side.pool);
      Object.assign(side, { lit: undefined, pool: undefined, stars: [] });
    }
    this.ringed.width = this.ringed.height = 0;
  }

  protected override settle() {
    this.rings.length = 0;
    this.surge = 0;
    this.meteor = undefined;
  }

  /** The place in the painting under a point of the window, and whether it is open water. */
  private under(x: number, y: number) {
    const { unit, originY, left, right, ratio } = this.layout;
    const side = this.sides[x < left ? 0 : 1];
    const inside = x < left ? x : x - right;
    const wet = Boolean(side.pool && side.pool.getContext('2d', { willReadFrequently: true })!
      .getImageData(Math.floor(inside * ratio / 2), Math.floor(y * ratio / 2), 1, 1).data[3]! > 12);
    return { x: side.start + inside / unit, y: (y - originY) / unit, wet };
  }

  protected override touch(x: number, y: number) {
    const at = this.under(x, y);
    if (at.wet) this.rings.push({ x: at.x, y: at.y, age: 0, force: 1 });
    else {
      this.surge = 1;
      // Once in a while the open sky answers with a single falling star.
      if (this.place.inSky && at.y < 250 && this.tone === 'midnight' && performance.now() - this.meteorAt > 5000) {
        this.meteorAt = performance.now();
        this.meteor = { x, y, age: 0, toward: x < this.layout.left ? 1 : -1 };
      }
    }
    if (this.rings.length > 8) this.rings.shift();
  }

  protected paint({ width, height, left, right, ratio }: Measure, { painting, guide, pool }: Layers, tone: Tone) {
    const { place } = this;
    const far = width - right;
    // Anchored to the foot of the window, so the shore stays grounded at any height.
    const unit = Math.max(height * 1.04 / place.height, Math.max(left, far) / 440);
    this.layout = { width, height, left, right, unit, ratio, originX: 0, originY: height - place.foot * unit };
    this.sides.forEach((side, index) => {
      const span = side.span = index ? far : left;
      side.start = place.start(span / unit, index === 1);
      forget(side.lit, side.pool);
      Object.assign(side, { lit: undefined, pool: undefined, stars: [] });
      const shown = span >= narrowest;
      for (const surface of [side.canvas, side.air]) {
        surface.width = shown ? Math.round(span * ratio) : 0;
        surface.height = shown ? Math.round(height * ratio) : 0;
        surface.style.width = `${shown ? span : 0}px`;
        surface.style.height = `${height}px`;
        surface.style.left = `${index ? right : 0}px`;
      }
      if (shown) this.paintSide(side, index === 1, painting, guide, pool, tone);
    });
    for (const side of this.sides) for (const { color = place.color } of side.stars) if (!this.dabs.has(color)) this.dabs.set(color, glimmer(color));
    this.draw();
  }

  private paintSide(side: Side, mirrored: boolean, painting: ImageBitmap, guide: ImageBitmap, pool: ImageBitmap, tone: Tone) {
    const { unit, ratio, originY } = this.layout;
    const { canvas, span, start } = side;
    const { place } = this;
    const { width, height } = canvas;
    const scale = unit * ratio;
    const sheet = () => {
      const page = document.createElement('canvas');
      page.width = width;
      page.height = height;
      return page.getContext('2d', { willReadFrequently: true })!;
    };
    const copy = (image: ImageBitmap) => {
      const pen = sheet();
      pen.imageSmoothingQuality = 'high';
      pen.setTransform(scale, 0, 0, scale, -start * scale, originY * ratio);
      pen.drawImage(image, 0, 0, place.width, place.height); // Pictures may be finer than the measurements
      const taken = pen.getImageData(0, 0, width, height);
      forget(pen.canvas);
      return taken;
    };
    const pixels = copy(painting);
    const guided = copy(guide);
    const marks = guided.data;
    const { data } = pixels;
    const limit = span / unit;

    // The painting thins into its own light long before the page begins.
    for (let y = 0, i = 0; y < height; y++) {
      for (let x = 0; x < width; x++, i += 4) {
        const inner = mirrored ? x / scale : limit - x / scale;
        data[i + 3] = data[i + 3]! * remains(inner, limit, marks[i]! / 2);
      }
    }
    canvas.getContext('2d')!.putImageData(pixels, 0, 0);

    side.stars = place.lights(tone, unit).flatMap((star) => {
      const x = Math.round((star.x - start) * scale);
      const y = Math.round((originY + star.y * unit) * ratio);
      const reach = Math.ceil(4 * scale);
      if (x < reach || y < reach || x >= width - reach || y >= height - reach) return [];
      if (!place.inSky) return [{ ...star, x: x / ratio, y: y / ratio, light: star.light * data[(y * width + x) * 4 + 3]! / 255 }];
      const open = (ax: number, ay: number) => marks[((y + ay * reach) * width + x + ax * reach) * 4 + 1]!;
      if (Math.min(open(0, 0), open(1, 0), open(-1, 0), open(0, 1), open(0, -1)) < 110) return [];
      const i = (y * width + x) * 4;
      const light = star.light * data[i + 3]! / 255 * ease((.5 - data[i]! / 255) / .25);
      return light > .05 ? [{ ...star, x: x / ratio, y: y / ratio, light }] : [];
    });
    // However much sky there is, a few bright stars are calmer than many faint ones.
    if (place.inSky) side.stars = side.stars.sort((a, b) => b.light - a.light).slice(0, 26);

    // Cloud borrows the soft color of the sky behind it, and a glint is the painted water itself with more light on it.
    const small = document.createElement('canvas');
    small.width = Math.max(1, Math.round(limit / 22));
    small.height = Math.max(1, Math.round(height / scale / 22));
    const tiny = small.getContext('2d')!;
    tiny.imageSmoothingQuality = 'high';
    const thinned = copied(pixels);
    tiny.drawImage(thinned, 0, 0, small.width, small.height);
    const soft = sheet();
    soft.imageSmoothingQuality = 'high';
    soft.drawImage(small, 0, 0, width, height);
    const sky = soft.getImageData(0, 0, width, height).data;
    forget(thinned, small, soft.canvas);
    const lift = place.lift[tone];
    const shore = (originY + place.shore * unit) * ratio;
    for (let i = 0, n = 0; i < marks.length; i += 4, n++) {
      const wet = n / width > shore;
      const paint = data[i + 3]!;
      const inside = marks[i + (wet ? 2 : 1)]! / 255;
      for (let of = 0; of < 3; of++) marks[i + of] = wet ? data[i + of]! * 1.3 + 4 : sky[i + of]! * 1.12 + lift[of]!;
      marks[i + 3] = paint * inside;
    }
    side.lit = copied(guided);

    // A ring takes the color of the water it crosses, with a little more light on it.
    const open = document.createElement('canvas');
    open.width = Math.ceil(width / 2);
    open.height = Math.ceil(height / 2);
    const wash = open.getContext('2d', { willReadFrequently: true })!;
    wash.setTransform(scale / 2, 0, 0, scale / 2, -start * scale / 2, originY * ratio / 2);
    wash.drawImage(pool, 0, 0, place.width, place.height);
    const wet = wash.getImageData(0, 0, open.width, open.height);
    for (let y = 0, i = 0; y < open.height; y++) for (let x = 0; x < open.width; x++, i += 4) {
      const n = (Math.min(height - 1, y * 2) * width + Math.min(width - 1, x * 2)) * 4;
      const shown = wet.data[i]! * data[n + 3]! / 255;
      for (let of = 0; of < 3; of++) wet.data[i + of] = tone === 'midnight' ? sky[n + of]! * 1.35 + 46 : 255 - (255 - sky[n + of]!) * .4;
      wet.data[i + 3] = shown;
    }
    wash.putImageData(wet, 0, 0);
    side.pool = open;
  }

  protected move(elapsed: number) {
    if (this.mode !== 'living') return false;
    this.pending += elapsed;
    if (this.pending < (this.rings.length || this.meteor ? pace / 2.4 : pace)) return true;
    // Night never stops, but it passes more quietly beside a writer. Lost time is never made up in a rush.
    this.time += Math.min(.2, this.pending) * (.62 + .38 * this.activity);
    const passed = Math.min(.2, this.pending);
    this.pending = 0;
    this.surge *= Math.exp(-passed / 1.6);
    for (const ring of this.rings) ring.age += passed;
    while (this.rings[0] && this.rings[0].age > 4.2) this.rings.shift();
    if (this.meteor && (this.meteor.age += passed) > 1.1) this.meteor = undefined;
    // A hand passing over open water leaves small rings behind it.
    const { hand } = this;
    if (hand.warm > .3 && Math.hypot(hand.vx, hand.vy) > 40 && !this.rings.some(({ age }) => age < .42)) {
      const at = this.under(hand.x, hand.y);
      if (at.wet) this.rings.push({ x: at.x, y: at.y, age: 0, force: .5 });
    }
    this.draw();
    return true;
  }

  /** Only the layer of air is ever redrawn. */
  protected draw() {
    const { unit, ratio, originY } = this.layout;
    const { ribbons, width, sway } = this.place;
    const scale = unit * ratio;
    const clouds = this.layers?.clouds;
    if (!clouds) return;
    for (const side of this.sides) {
      const { air, lit, start, stars: seen } = side;
      if (!air.width || !lit) continue;
      const pen = air.getContext('2d')!;
      pen.setTransform(1, 0, 0, 1, 0, 0);
      pen.globalCompositeOperation = 'source-over';
      pen.globalAlpha = 1;
      pen.clearRect(0, 0, air.width, air.height);

      pen.setTransform(scale, 0, 0, scale, -start * scale, originY * ratio);
      for (const { y, size, speed, light } of ribbons) {
        const wide = clouds.width * size;
        const from = (this.time * speed) % wide - wide;
        pen.globalAlpha = light;
        for (let x = from; x < width; x += wide) if (x + wide > start) pen.drawImage(clouds, x, y, wide, clouds.height * size);
      }
      // The water keeps the same light while writing: a change over its whole surface would draw the eye.
      pen.globalAlpha = 1;
      this.drawGlints(pen, side);

      pen.setTransform(1, 0, 0, 1, 0, 0);
      pen.globalAlpha = 1;
      pen.globalCompositeOperation = 'source-in';
      pen.drawImage(lit, 0, 0);

      pen.globalCompositeOperation = 'source-over';
      pen.setTransform(ratio, 0, 0, ratio, 0, 0);
      for (const { x, y, size, light, rate, seed, color = this.place.color } of seen) {
        // Every light brightens and dims by itself over many seconds, and never goes out. A hand nearby warms it.
        const near = this.near(x + (side === this.sides[0] ? 0 : this.layout.right), y, 190);
        pen.globalAlpha = Math.min(1, light * (1 + near * 1.5 + this.surge * .9) * (1 + sway[0] * drift(this.time * rate, seed) + sway[1] * drift(this.time * rate * 3.7, seed + 90)));
        const wide = size * (1 + near * .25);
        pen.drawImage(this.dabs.get(color)!, x - wide / 2, y - wide / 2, wide, wide);
      }
      this.drawRings(pen, side);
      this.drawMeteor(pen, side);
    }
  }

  /** Rings open slowly, flattened by distance like everything else on the water, and only open water shows them. */
  private drawRings(pen: CanvasRenderingContext2D, side: Side) {
    const { pool, start, span } = side;
    const { unit, ratio, originY } = this.layout;
    const seen = this.rings.filter(({ x }) => (x - start) * unit > -60 && (x - start) * unit < span + 60);
    if (!pool || !seen.length) return;
    const { ringed } = this;
    ringed.width = pool.width;
    ringed.height = pool.height;
    const line = ringed.getContext('2d')!;
    const scale = unit * ratio / 2;
    line.setTransform(scale, 0, 0, scale, -start * scale, originY * ratio / 2);
    line.strokeStyle = '#fff';
    for (const { x, y, age, force } of seen) {
      const distance = Math.max(8, y - this.place.water.horizon);
      const wide = Math.min(1, .35 + distance / 190);
      for (let n = 0; n < 3; n++) {
        const grown = age - n * .38;
        if (grown <= 0) continue;
        const reach = (5 + grown * 24) * wide * (.6 + force * .4);
        line.globalAlpha = force * .62 * ease(grown / .25) * (1 - ease(grown / 3.2)) * (1 - n * .22);
        line.lineWidth = (1.1 + grown * .55) * wide;
        line.beginPath();
        line.ellipse(x, y, reach, reach * (.16 + distance / 1500), 0, 0, Math.PI * 2);
        line.stroke();
      }
    }
    line.globalAlpha = 1;
    line.setTransform(1, 0, 0, 1, 0, 0);
    line.globalCompositeOperation = 'source-in';
    line.drawImage(pool, 0, 0);
    line.globalCompositeOperation = 'source-over';
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.globalAlpha = 1;
    pen.drawImage(ringed, 0, 0, pool.width * 2, pool.height * 2);
  }

  private drawMeteor(pen: CanvasRenderingContext2D, side: Side) {
    const { meteor, layout: { ratio, left, right, unit } } = this;
    if (!meteor || (meteor.x < left) !== (side === this.sides[0])) return;
    const x = meteor.x - (meteor.x < left ? 0 : right);
    const gone = ease(meteor.age / 1.1);
    const head = { x: x + meteor.toward * gone * 92 * unit, y: meteor.y + gone * 40 * unit };
    const tail = { x: head.x - meteor.toward * 46 * unit * Math.sin(gone * Math.PI), y: head.y - 20 * unit * Math.sin(gone * Math.PI) };
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    const trail = pen.createLinearGradient(tail.x, tail.y, head.x, head.y);
    trail.addColorStop(0, `rgb(${this.place.color} / 0)`);
    trail.addColorStop(1, `rgb(${this.place.color} / ${.62 * Math.sin(Math.min(1, meteor.age / 1.1) * Math.PI)})`);
    pen.globalAlpha = 1;
    pen.strokeStyle = trail;
    pen.lineWidth = 1.5;
    pen.lineCap = 'round';
    pen.beginPath();
    pen.moveTo(tail.x, tail.y);
    pen.lineTo(head.x, head.y);
    pen.stroke();
  }

  /** Each short stroke of light wakes and fades where it lies. Nothing travels, so the water itself stays still. */
  private drawGlints(pen: CanvasRenderingContext2D, { start, span }: Side) {
    const { top, bottom, horizon } = this.place.water;
    const { glints } = this;
    const width = glints.width = Math.ceil(span / this.layout.unit / stroke.fine) + 2;
    const height = glints.height = Math.ceil((bottom - top) / stroke.high);
    const sheet = glints.getContext('2d')!;
    const image = sheet.createImageData(width, height);
    const first = Math.floor(start / stroke.fine);
    for (let row = 0; row < height; row++) {
      const distance = top + row * stroke.high - horizon;
      const length = (6 + distance * .075) / stroke.fine;
      const shift = drift(row, 71) * 40 + 80;
      let known = -1, a = 0, b = 0;
      for (let x = 0; x < width; x++) {
        const at = (first + x) / length + shift;
        const n = Math.floor(at);
        if (n !== known) {
          const wake = (k: number) => {
            const seed = k * 1.37 + row * 17.9;
            return drift(this.time * (.16 + .06 * drift(k, row + 5)), seed);
          };
          a = n === known + 1 ? b : wake(n);
          b = wake(n + 1);
          known = n;
        }
        const light = Math.max(0, a + (b - a) * ease(at - n) - .12);
        const i = (row * width + x) * 4;
        image.data[i] = image.data[i + 1] = image.data[i + 2] = 255;
        image.data[i + 3] = 255 * Math.min(1, light * 1.3);
      }
    }
    sheet.putImageData(image, 0, 0);
    pen.drawImage(glints, first * stroke.fine, top, width * stroke.fine, height * stroke.high);
  }
}

function copied(pixels: ImageData) {
  const canvas = document.createElement('canvas');
  canvas.width = pixels.width;
  canvas.height = pixels.height;
  canvas.getContext('2d')!.putImageData(pixels, 0, 0);
  return canvas;
}

/** A small dab of pale paint rather than a glow. */
function glimmer(color: string) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 10;
  const pen = canvas.getContext('2d')!;
  const dab = pen.createRadialGradient(5, 5, 0, 5, 5, 5);
  for (let j = 0; j <= 5; j++) dab.addColorStop(.2 + .8 * j / 5, `rgb(${color} / ${ease(1 - j / 5)})`);
  pen.fillStyle = dab;
  pen.fillRect(0, 0, 10, 10);
  return canvas;
}
