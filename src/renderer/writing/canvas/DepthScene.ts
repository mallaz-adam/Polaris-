import { between, drift, ease } from './maple';
import { forget, narrowest, PaintedScene, picture, remains, type Measure, type Tone } from './PaintedScene';

export const depths = ['back', 'mid', 'near', 'front'] as const;
export type Depth = 0 | 1 | 2 | 3;
export type DepthLayers = Record<typeof depths[number] | 'mist', ImageBitmap> & { extra?: ImageBitmap };
export type Pen = CanvasRenderingContext2D;
export type Side = {
  index: 0 | 1;
  from: number; // Its left edge in the window, in pixels
  span: number;
  start: number; // The same edge in the scene
  canvas: HTMLCanvasElement;
  sheets: HTMLCanvasElement[];
  edge?: HTMLCanvasElement;
  dust: Mote[][];
};
type Mote = { x: number; y: number; size: number; speed: number; seed: number };
type DustKind = { count: number; most: number; size: readonly [number, number]; speed: readonly [number, number]; sway: number; light: number };

export const world = { width: 1800, height: 1000 };
const slack = 12; // Pixels of each sheet beyond the margin, so a turned head never finds its end
const pad = 16;
const turning = [0, 2.2, 5, 10] as const; // How far each depth shifts when the hand moves from one edge to the other
const pace = .028;

/**
 * A place with real depth. Its four sheets stand one behind another, and weather, light and small things move between them.
 * The landscape itself holds still. Only when a hand passes over it do the depths shift a little, as when a head is turned.
 */
export abstract class DepthScene extends PaintedScene<DepthLayers> {
  protected readonly sides: readonly [Side, Side];
  protected time = Math.random() * 900;
  protected living = 0; // Fades what moves in and out
  private pending = 0;
  private readonly look = { x: 0, y: 0 };
  private glowing?: HTMLCanvasElement;
  private bank?: HTMLCanvasElement;
  private mote?: HTMLCanvasElement;

  constructor(host: HTMLElement, private readonly place: {
    name: string;
    extra?: string;
    /** Where each margin opens on the scene, for a margin this wide. */
    start: (span: number, right: boolean) => number;
    mist: Record<Tone, string>;
    glow: Record<Tone, string>;
    dust: Record<Tone, string>;
    motes: readonly DustKind[];
  }) {
    super(host);
    const side = (index: 0 | 1): Side => ({
      index, from: 0, span: 0, start: 0, canvas: document.createElement('canvas'), sheets: [],
      dust: place.motes.map(({ most, size, speed }) => Array.from({ length: most }, () => ({
        x: Math.random(), y: Math.random(), size: between(...size), speed: between(...speed), seed: between(1, 900),
      }))),
    });
    this.sides = [side(0), side(1)];
    host.append(...this.surfaces());
  }

  /** What stands in front of one depth and behind the next. */
  protected abstract within(pen: Pen, side: Side, depth: Depth): void;
  protected abstract advance(dt: number, calm: number): void;
  protected furnish(_layers: DepthLayers, _tone: Tone) {}
  /** How many answers to the writer's hand are still going on, on each side. */
  protected answers(): [number, number] { return [0, 0]; }

  protected surfaces() { return this.sides.map(({ canvas }) => canvas); }

  protected async load(tone: Tone): Promise<DepthLayers> {
    const { name, extra } = this.place;
    const [mist, more, ...sheets] = await Promise.all([picture('mist'), extra ? picture(extra) : undefined, ...depths.map((depth) => picture(`${name}-${depth}-${tone}`))]);
    const [back, mid, near, front] = sheets as [ImageBitmap, ImageBitmap, ImageBitmap, ImageBitmap];
    return { back, mid, near, front, mist, ...(more && { extra: more }) };
  }

  override inspect() {
    return { ...super.inspect(), time: this.time, living: this.living, loose: this.answers(), look: { ...this.look } };
  }

  protected override clear() {
    for (const side of this.sides) {
      forget(...side.sheets, side.edge);
      side.sheets = [];
      side.edge = undefined;
    }
    forget(this.glowing, this.bank, this.mote);
    this.glowing = this.bank = this.mote = undefined;
  }

  protected override settle() {
    if (this.reduced.matches) this.living = this.look.x = this.look.y = 0;
  }

  protected paint({ width, height, left, right, ratio }: Measure, layers: DepthLayers, tone: Tone) {
    this.clear();
    const far = width - right;
    const unit = Math.max((height + slack * 2) / world.height, Math.max(left, far) / (world.width / 2 - pad));
    this.layout = { width, height, left, right, unit, ratio, originX: 0, originY: height + slack - world.height * unit };
    this.glowing = round(128, this.place.glow[tone], 2.6);
    this.mote = round(32, this.place.dust[tone], 1.5);
    this.bank = tinted(layers.mist, this.place.mist[tone]);
    for (const side of this.sides) {
      const { index, canvas } = side;
      const span = side.span = index ? far : left;
      const shown = span >= narrowest;
      side.from = index ? right : 0;
      const wide = span / unit;
      side.start = Math.max(pad, Math.min(world.width - pad - wide, this.place.start(wide, index === 1)));
      canvas.width = shown ? Math.round(span * ratio) : 0;
      canvas.height = shown ? Math.round(height * ratio) : 0;
      Object.assign(canvas.style, { width: `${shown ? span : 0}px`, height: `${height}px`, left: `${side.from}px` });
      if (!shown) continue;
      side.sheets = depths.map((depth) => {
        const sheet = document.createElement('canvas');
        sheet.width = Math.round((span + slack * 2) * ratio);
        sheet.height = Math.round((height + slack * 2) * ratio);
        const pen = sheet.getContext('2d')!;
        pen.imageSmoothingQuality = 'high';
        pen.setTransform(unit * ratio, 0, 0, unit * ratio, (slack - side.start * unit) * ratio, (slack + this.layout.originY) * ratio);
        pen.drawImage(layers[depth], 0, 0, world.width, world.height);
        return sheet;
      });
      // The scene thins into the page's own color long before the words begin.
      const grained = document.createElement('canvas');
      const edge = side.edge = document.createElement('canvas');
      edge.width = grained.width = canvas.width;
      edge.height = grained.height = canvas.height;
      const fade = new ImageData(edge.width, edge.height);
      const remaining = Array.from({ length: edge.width }, (_, x) => {
        const across = (x + .5) / ratio;
        return 255 * remains((index ? across : span - across) / unit, wide, 0);
      });
      // A little grain, or so slow a fade would show its steps as upright stripes.
      for (let i = 0; i < fade.data.length; i += 4) {
        const left = remaining[(i / 4) % edge.width]!;
        fade.data[i + 3] = left <= 0 ? 0 : left + (Math.random() - .5) * 3.2;
      }
      grained.getContext('2d', { willReadFrequently: true })!.putImageData(fade, 0, 0);
      edge.getContext('2d')!.drawImage(grained, 0, 0); // Kept beside the picture in graphics memory, where it is used
      forget(grained);
    }
    this.furnish(layers, tone);
    this.draw();
  }

  protected move(elapsed: number) {
    const living = this.mode === 'living';
    if (!living && this.living === 0) return false;
    this.pending += elapsed;
    if (this.pending < pace) return true;
    const dt = Math.min(.1, this.pending); // Lost time is never made up in a rush
    this.pending = 0;
    this.living = Math.min(1, Math.max(0, this.living + (living ? dt / 2.2 : -dt / .9)));
    const calm = .5 + .5 * this.activity; // Slower beside a writer, never stopped
    this.time += dt * calm;
    const { hand, look, layout: { width, height } } = this;
    const follow = 1 - Math.exp(-dt * 2.2);
    look.x += ((hand.x / width * 2 - 1) * hand.warm - look.x) * follow;
    look.y += ((hand.y / height * 2 - 1) * hand.warm - look.y) * follow;
    this.sides.forEach((side) => {
      if (side.span < narrowest) return;
      side.dust.forEach((motes, kind) => {
        const { sway } = this.place.motes[kind]!;
        for (const mote of motes) {
          mote.y += mote.speed * (1 + .5 * drift(this.time * .3, mote.seed)) * calm * dt / height;
          mote.x += drift(this.time * .17, mote.seed + 9) * sway * calm * dt / side.span;
          const felt = this.near(side.from + mote.x * side.span, mote.y * height, 160);
          if (felt > .01) {
            mote.x += hand.vx * .28 * felt * dt / side.span;
            mote.y += hand.vy * .28 * felt * dt / height;
          }
          mote.x -= Math.floor((mote.x + .05) / 1.1) * 1.1;
          mote.y -= Math.floor((mote.y + .05) / 1.1) * 1.1;
        }
      });
    });
    this.advance(dt, calm);
    this.draw();
    return true;
  }

  /** Where a place in the scene lies on one margin's canvas, in pixels of the window. */
  protected spot(side: Side, x: number, y: number, depth: number): [number, number] {
    const { unit, originY } = this.layout;
    const shift = turning[Math.min(3, Math.floor(depth)) as Depth];
    return [(x - side.start) * unit - this.look.x * shift, originY + y * unit - this.look.y * shift * .4];
  }

  protected draw() {
    const { ratio, height } = this.layout;
    for (const side of this.sides) {
      const { canvas, edge, sheets, span } = side;
      if (!canvas.width || !edge || !sheets.length) continue;
      const pen = canvas.getContext('2d')!;
      const plain = () => { pen.globalAlpha = 1; pen.globalCompositeOperation = 'source-over'; pen.setTransform(ratio, 0, 0, ratio, 0, 0); };
      plain();
      pen.clearRect(0, 0, span, height);
      for (const depth of [0, 1, 2, 3] as const) {
        const shift = turning[depth];
        pen.drawImage(sheets[depth]!, -slack - this.look.x * shift, -slack - this.look.y * shift * .4, span + slack * 2, height + slack * 2);
        this.within(pen, side, depth);
        plain();
        if (this.living && depth) this.sparkle(pen, side, depth - 1);
        plain();
      }
      pen.globalCompositeOperation = 'destination-in';
      pen.drawImage(edge, 0, 0, span, height);
      plain();
    }
  }

  /** Fine things in the air. Each is seen only while it catches the light. */
  private sparkle(pen: Pen, side: Side, kind: number) {
    const { height } = this.layout;
    const { count, light } = this.place.motes[kind]!;
    const shown = Math.round(Math.min(side.dust[kind]!.length, side.span * height / 1e5 * count));
    for (const mote of side.dust[kind]!.slice(0, shown)) {
      const glint = Math.max(0, drift(this.time * .55, mote.seed + 40)) ** 1.4;
      if (glint < .03) continue;
      pen.globalAlpha = this.living * light * glint * (.45 + .55 * this.activity);
      pen.drawImage(this.mote!, mote.x * side.span - mote.size, mote.y * height - mote.size, mote.size * 2, mote.size * 2);
    }
  }

  /** A soft light, adding to the dark or warming the paper. */
  protected shine(pen: Pen, x: number, y: number, size: number, strength: number, flat = 1) {
    if (strength < .004) return;
    pen.globalCompositeOperation = this.tone === 'parchment' ? 'multiply' : 'lighter';
    pen.globalAlpha = Math.min(1, strength);
    pen.drawImage(this.glowing!, x - size, y - size * flat, size * 2, size * 2 * flat);
    pen.globalAlpha = 1;
    pen.globalCompositeOperation = 'source-over';
  }

  /** A bank of mist that drifts without end. Heights are in scene units. */
  protected fog(pen: Pen, side: Side, y: number, high: number, speed: number, strength: number, depth: number, offset: number) {
    const { unit } = this.layout;
    const wide = high * 4.6 * unit;
    const [, top] = this.spot(side, 0, y, depth);
    const passed = (side.start + offset) * unit + this.time * speed * unit;
    const along = passed - Math.floor(passed / wide) * wide;
    pen.globalAlpha = strength * (.82 + .18 * drift(this.time * .09, offset));
    for (let x = -along; x < side.span; x += wide) pen.drawImage(this.bank!, x, top, wide + 1, high * unit);
    pen.globalAlpha = 1;
  }
}

/** A soft round light. The higher the falloff, the tighter its heart. */
export function round(size: number, color: string, falloff: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const pen = canvas.getContext('2d')!;
  const fill = pen.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (let n = 0; n <= 12; n++) fill.addColorStop(n / 12, `rgb(${color} / ${(1 - ease(n / 12)) ** falloff})`);
  pen.fillStyle = fill;
  pen.fillRect(0, 0, size, size);
  return canvas;
}

export function tinted(image: ImageBitmap, color: string) {
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const pen = canvas.getContext('2d')!;
  pen.drawImage(image, 0, 0);
  pen.globalCompositeOperation = 'source-in';
  pen.fillStyle = `rgb(${color})`;
  pen.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}
