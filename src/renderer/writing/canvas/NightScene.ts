import { drift, ease } from './maple';
import { narrowest, PaintedScene, picture, type Measure, type Tone } from './PaintedScene';

type Layers = { night: HTMLImageElement; guide: HTMLImageElement; clouds: HTMLImageElement };
type Star = { x: number; y: number; size: number; light: number; rate: number; seed: number };
type Side = {
  start: number; span: number; stars: Star[];
  canvas: HTMLCanvasElement; // The painting. Painted once for each size, then never touched
  air: HTMLCanvasElement; // Everything that moves
  lit?: HTMLCanvasElement; // The colors cloud and water take on, already cut to where they may appear
};

const painting = { width: 1000, height: 750 };
const moon = { x: 588, y: 336 };
const pace = .064; // Nothing here is quick enough to need more than about 15 drawings a second
/** Two ribbons of thin cloud in one wind, the farther one slower. Their joins never meet in the same place. */
const ribbons = [{ y: 62, size: 1, speed: 1.5, light: .6 }, { y: 34, size: 1.37, speed: .95, light: .5 }] as const;
/** Glints are short level strokes. The lake and the moon's reflection in the dark pool below it. */
const waters = [{ top: 402, bottom: 604, horizon: 388 }, { top: 660, bottom: 706, horizon: 596 }] as const;
const stroke = { high: 2, fine: 3 };

/** A few quiet stars in the open sky, always in the same places. The moon's own light hides those near it. */
const stars: readonly Star[] = Array.from({ length: 170 }, (_, n) => {
  const chance = (of: number) => drift(n, of) / 2 + .5;
  return { x: chance(3) * painting.width, y: 18 + chance(17) * 260, size: 2.6 + chance(29) ** 3 * 2.6, light: .3 + chance(41) * .4, rate: .07 + chance(53) * .13, seed: n + 200 };
}).filter(({ x, y }) => Math.hypot(x - moon.x, y - moon.y) > 150);

/**
 * A moonlit lake beside a ruined abbey, as if seen through a window. The painting is completely still.
 * On a separate layer above it, thin cloud crosses the open sky, stars keep their own time and light touches the water.
 */
export class NightScene extends PaintedScene<Layers> {
  private readonly sides: readonly [Side, Side];
  private time = Math.random() * 900;
  private pending = 0;
  private star?: HTMLCanvasElement;
  private readonly glints = document.createElement('canvas');

  constructor(host: HTMLElement) {
    super(host);
    const side = (): Side => ({ start: 0, span: 0, canvas: document.createElement('canvas'), air: document.createElement('canvas'), stars: [] });
    this.sides = [side(), side()];
    host.append(...this.surfaces());
  }

  protected surfaces() {
    return this.sides.flatMap(({ canvas, air }) => [canvas, air]);
  }

  protected async load(tone: Tone): Promise<Layers> {
    const [night, guide, clouds] = await Promise.all([picture(`night-${tone}`), picture('night-guide'), picture('night-clouds')]);
    return { night, guide, clouds };
  }

  override inspect() {
    return { ...super.inspect(), time: this.time, stars: this.sides.map((side) => side.stars.length) };
  }

  protected override clear() {
    for (const side of this.sides) Object.assign(side, { lit: undefined, stars: [] });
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
      Object.assign(side, { lit: undefined, stars: [] });
      const shown = span >= narrowest;
      for (const surface of [side.canvas, side.air]) {
        surface.width = shown ? Math.round(span * ratio) : 0;
        surface.height = shown ? Math.round(height * ratio) : 0;
        surface.style.width = `${shown ? span : 0}px`;
        surface.style.height = `${height}px`;
        surface.style.left = `${index ? right : 0}px`;
      }
      if (shown) this.paintSide(side, index === 1, night, guide, tone);
    });
    this.star = glimmer();
    this.draw();
  }

  private paintSide(side: Side, mirrored: boolean, night: HTMLImageElement, guide: HTMLImageElement, tone: Tone) {
    const { unit, ratio, originY } = this.layout;
    const { canvas, span, start } = side;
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
    const pixels = copy(night);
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

    // On pale paper a star would only be a speck.
    side.stars = tone === 'parchment' ? [] : stars.flatMap((star) => {
      const x = Math.round((star.x - start) * scale);
      const y = Math.round((originY + star.y * unit) * ratio);
      const reach = Math.ceil(4 * scale);
      if (x < reach || y < reach || x >= width - reach || y >= height - reach) return [];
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
    const lift = tone === 'midnight' ? [30, 34, 40] : [8, 8, 7];
    const lake = (originY + 396 * unit) * ratio;
    for (let i = 0, n = 0; i < marks.length; i += 4, n++) {
      const water = n / width > lake;
      const paint = data[i + 3]!;
      const inside = marks[i + (water ? 2 : 1)]! / 255;
      for (let of = 0; of < 3; of++) marks[i + of] = water ? data[i + of]! * 1.38 + 5 : sky[i + of]! * 1.12 + lift[of]!;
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
        for (let x = from; x < painting.width; x += wide) if (x + wide > start) pen.drawImage(clouds, x, y, wide, clouds.height * size);
      }
      pen.globalAlpha = .55 + .45 * this.activity;
      for (const water of waters) this.drawGlints(pen, side, water);

      pen.setTransform(1, 0, 0, 1, 0, 0);
      pen.globalAlpha = 1;
      pen.globalCompositeOperation = 'source-in';
      pen.drawImage(lit, 0, 0);

      pen.globalCompositeOperation = 'source-over';
      pen.setTransform(ratio, 0, 0, ratio, 0, 0);
      for (const { x, y, size, light, rate, seed } of seen) {
        // Every star brightens and dims by itself over many seconds, and never goes out.
        pen.globalAlpha = light * (1 + .32 * drift(this.time * rate, seed) + .08 * drift(this.time * rate * 3.7, seed + 90));
        pen.drawImage(this.star!, x - size / 2, y - size / 2, size, size);
      }
    }
  }

  /** Each short stroke of light wakes and fades where it lies. Nothing travels, so the lake itself stays still. */
  private drawGlints(pen: CanvasRenderingContext2D, { start, span }: Side, { top, bottom, horizon }: typeof waters[number]) {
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
            return drift(this.time * (.27 + .12 * drift(k, row + 5)), seed);
          };
          a = n === known + 1 ? b : wake(n);
          b = wake(n + 1);
          known = n;
        }
        const light = Math.max(0, a + (b - a) * ease(at - n) - .02);
        const i = (row * width + x) * 4;
        image.data[i] = image.data[i + 1] = image.data[i + 2] = 255;
        image.data[i + 3] = 255 * Math.min(1, light * 1.5);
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
function glimmer() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 10;
  const pen = canvas.getContext('2d')!;
  const dab = pen.createRadialGradient(5, 5, 0, 5, 5, 5);
  for (let j = 0; j <= 5; j++) dab.addColorStop(.2 + .8 * j / 5, `rgb(226 222 205 / ${ease(1 - j / 5)})`);
  pen.fillStyle = dab;
  pen.fillRect(0, 0, 10, 10);
  return canvas;
}
