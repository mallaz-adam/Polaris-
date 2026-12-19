import { drift, ease } from './maple';
import { narrowest, PaintedScene, picture, type Measure, type Tone } from './PaintedScene';

type Layers = { painting: HTMLImageElement; guide: HTMLImageElement; clouds: HTMLImageElement };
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
    const [painting, guide, clouds] = await Promise.all([picture(`${name}-${tone}`), picture(`${name}-guide`), picture('night-clouds')]);
    return { painting, guide, clouds };
  }

  override inspect() {
    return { ...super.inspect(), time: this.time, stars: this.sides.map((side) => side.stars.length) };
  }

  protected override clear() {
    for (const side of this.sides) Object.assign(side, { lit: undefined, stars: [] });
  }

  protected paint({ width, height, left, right, ratio }: Measure, { painting, guide }: Layers, tone: Tone) {
    const { place } = this;
    const far = width - right;
    // Anchored to the foot of the window, so the shore stays grounded at any height.
    const unit = Math.max(height * 1.04 / place.height, Math.max(left, far) / 440);
    this.layout = { width, height, left, right, unit, ratio, originX: 0, originY: height - place.foot * unit };
    this.sides.forEach((side, index) => {
      const span = side.span = index ? far : left;
      side.start = place.start(span / unit, index === 1);
      Object.assign(side, { lit: undefined, stars: [] });
      const shown = span >= narrowest;
      for (const surface of [side.canvas, side.air]) {
        surface.width = shown ? Math.round(span * ratio) : 0;
        surface.height = shown ? Math.round(height * ratio) : 0;
        surface.style.width = `${shown ? span : 0}px`;
        surface.style.height = `${height}px`;
        surface.style.left = `${index ? right : 0}px`;
      }
      if (shown) this.paintSide(side, index === 1, painting, guide, tone);
    });
    for (const side of this.sides) for (const { color = place.color } of side.stars) if (!this.dabs.has(color)) this.dabs.set(color, glimmer(color));
    this.draw();
  }

  private paintSide(side: Side, mirrored: boolean, painting: HTMLImageElement, guide: HTMLImageElement, tone: Tone) {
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
    const copy = (image: HTMLImageElement) => {
      const pen = sheet();
      pen.imageSmoothingQuality = 'high';
      pen.setTransform(scale, 0, 0, scale, -start * scale, originY * ratio);
      pen.drawImage(image, 0, 0);
      return pen.getImageData(0, 0, width, height);
    };
    const pixels = copy(painting);
    const guided = copy(guide);
    const marks = guided.data;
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

    // Cloud borrows the soft color of the sky behind it, and a glint is the painted water itself with more light on it.
    const small = document.createElement('canvas');
    small.width = Math.max(1, Math.round(limit / 22));
    small.height = Math.max(1, Math.round(height / scale / 22));
    const tiny = small.getContext('2d')!;
    tiny.imageSmoothingQuality = 'high';
    tiny.drawImage(copied(pixels), 0, 0, small.width, small.height);
    const soft = sheet();
    soft.imageSmoothingQuality = 'high';
    soft.drawImage(small, 0, 0, width, height);
    const sky = soft.getImageData(0, 0, width, height).data;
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
  }

  protected move(elapsed: number) {
    if (this.mode !== 'living') return false;
    this.pending += elapsed;
    if (this.pending < pace) return true;
    // Night never stops, but it passes more quietly beside a writer. Lost time is never made up in a rush.
    this.time += Math.min(.2, this.pending) * (.62 + .38 * this.activity);
    this.pending = 0;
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
        // Every light brightens and dims by itself over many seconds, and never goes out.
        pen.globalAlpha = light * (1 + sway[0] * drift(this.time * rate, seed) + sway[1] * drift(this.time * rate * 3.7, seed + 90));
        pen.drawImage(this.dabs.get(color)!, x - size / 2, y - size / 2, size, size);
      }
    }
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
