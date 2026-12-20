import { between, drift, ease, windAt } from './maple';
import { forget, narrowest, PaintedScene, picture, remains, type Measure, type Tone } from './PaintedScene';

type Layers = { winter: ImageBitmap; guide: ImageBitmap };
type Flake = {
  x: number; // Across the margin, 0 to 1
  fallen: number; // From the sky to where it lands, 0 to 1
  lands: number; // Painted height at which it meets the snow
  size: number; speed: number; light: number; shape: number; turn: number; seed: number;
};
type Side = { start: number; span: number; canvas: HTMLCanvasElement; snow: HTMLCanvasElement; near?: HTMLCanvasElement; edge?: HTMLCanvasElement; flakes: Flake[][]; loose: Flake[][] };

const painting = { width: 920, height: 921 };
const sky = 40; // Snow appears below the toolbar
const pace = .028; // Snow this slow needs no more than about 30 drawings a second

/** From the far wood to the writer's window. Sizes and speeds are in screen pixels, counts per 100,000 of them. */
const depths = [
  { count: 42, most: 260, size: [2.2, 3.6], speed: [8, 15], wind: 3, sway: 3, light: [.42, .8], lands: [600, 735], rate: .21, quiet: .6 },
  { count: 12, most: 80, size: [4, 7], speed: [19, 33], wind: 8, sway: 9, light: [.5, .88], lands: [700, 900], rate: .33, quiet: .5 },
  { count: 1.9, most: 12, size: [13, 21], speed: [36, 54], wind: 15, sway: 13, light: [.24, .42], lands: [960, 1000], rate: .27, quiet: .3 },
] as const;
const shapes = 5;

/**
 * A snowbound wood on both sides of the manuscript. The painting never moves.
 * Snow falls in front of it at three depths, and the farthest passes behind the nearer trees.
 */
export class WinterScene extends PaintedScene<Layers> {
  private readonly sides: readonly [Side, Side];
  private sprites: HTMLCanvasElement[][] = [];
  private time = Math.random() * 900;
  private pending = 0;
  private snowing = 0;

  constructor(host: HTMLElement) {
    super(host);
    const side = (): Side => ({
      start: 0, span: 0, canvas: document.createElement('canvas'), snow: document.createElement('canvas'),
      flakes: depths.map((_, depth) => Array.from({ length: depths[depth]!.most }, () => this.flake(depth, Math.random()))),
      loose: depths.map(() => []),
    });
    this.sides = [side(), side()];
    host.append(...this.surfaces());
  }

  protected surfaces() {
    return this.sides.flatMap(({ canvas, snow }) => [canvas, snow]);
  }

  protected async load(tone: Tone): Promise<Layers> {
    const [winter, guide] = await Promise.all([picture(`winter-${tone}`), picture('winter-guide')]);
    return { winter, guide };
  }

  override inspect() {
    return { ...super.inspect(), time: this.time, snowing: this.snowing, loose: this.sides.map((side) => side.loose.reduce((sum, { length }) => sum + length, 0)), flakes: this.sides.map((side) => depths.map((_, depth) => this.falling(side, depth).length)) };
  }

  protected override clear() {
    for (const side of this.sides) {
      forget(side.near, side.edge);
      Object.assign(side, { near: undefined, edge: undefined });
    }
  }

  protected override settle() {
    if (this.reduced.matches) this.snowing = 0;
    for (const side of this.sides) for (const loose of side.loose) loose.length = 0;
  }

  /** A touched branch lets go of a little snow. */
  protected override touch(x: number, y: number) {
    const { left, right, unit, originY, height } = this.layout;
    const side = this.sides[x < left ? 0 : 1];
    const inside = x - (x < left ? 0 : right);
    for (const [depth, count] of [[0, 16], [1, 8]] as const) {
      const loose = side.loose[depth]!;
      for (let n = 0; n < count && loose.length < 48; n++) {
        const flake = this.flake(depth, 0);
        const ground = Math.min(height + 20, originY + flake.lands * unit);
        flake.x = (inside + between(-1, 1) * between(0, 46)) / side.span;
        flake.fallen = (y + between(-26, 18) - sky) / (ground - sky);
        flake.speed *= between(1.1, 2.1);
        flake.light *= between(.7, 1);
        if (flake.fallen > 0 && flake.fallen < .96) loose.push(flake);
      }
    }
  }

  private flake(depth: number, fallen: number): Flake {
    const { size, speed, light, lands } = depths[depth]!;
    const near = Math.random() ** 1.5; // Most flakes are small
    return {
      x: Math.random(), fallen, lands: between(lands[0], lands[1]), size: size[0] + (size[1] - size[0]) * near,
      speed: (speed[0] + (speed[1] - speed[0]) * near) * between(.85, 1.15),
      light: between(light[0], light[1]), shape: Math.floor(Math.random() * shapes), turn: between(0, 6.3), seed: between(1, 900),
    };
  }

  /** The same quiet density in a narrow margin and a wide one. */
  private falling({ span, flakes }: Side, depth: number) {
    const { count, most } = depths[depth]!;
    return span < narrowest ? [] : flakes[depth]!.slice(0, Math.min(most, Math.round(span * this.layout.height / 1e5 * count)));
  }

  protected paint({ width, height, left, right, ratio }: Measure, { winter, guide }: Layers, tone: Tone) {
    const far = width - right;
    // Anchored to the foot of the window, so the snow on the ground stays grounded at any height.
    const unit = Math.max(height * 1.04 / painting.height, Math.max(left, far) / 440);
    this.layout = { width, height, left, right, unit, ratio, originX: 0, originY: height - 905 * unit };
    this.sides.forEach((side, index) => {
      const span = side.span = index ? far : left;
      side.start = index ? painting.width - 4 - span / unit : 4;
      const shown = span >= narrowest;
      for (const surface of [side.canvas, side.snow]) {
        surface.width = shown ? Math.round(span * ratio) : 0;
        surface.height = shown ? Math.round(height * ratio) : 0;
        surface.style.width = `${shown ? span : 0}px`;
        surface.style.height = `${height}px`;
        surface.style.left = `${index ? right : 0}px`;
      }
      if (shown) this.paintSide(side, index === 1, winter, guide);
    });
    this.sprites = depths.map(({ size }, depth) => Array.from({ length: shapes }, (_, shape) => sprite(Math.ceil(size[1] * ratio), depth, shape, tone)));
    this.draw();
  }

  private paintSide(side: Side, mirrored: boolean, winter: ImageBitmap, guide: ImageBitmap) {
    const { unit, ratio, originY } = this.layout;
    const { canvas, span, start } = side;
    const { width, height } = canvas;
    const scale = unit * ratio;
    const copy = (image: ImageBitmap) => {
      const sheet = document.createElement('canvas');
      sheet.width = width;
      sheet.height = height;
      const pen = sheet.getContext('2d', { willReadFrequently: true })!;
      pen.imageSmoothingQuality = 'high';
      pen.setTransform(scale, 0, 0, scale, -start * scale, originY * ratio);
      pen.drawImage(image, 0, 0, painting.width, painting.height); // Pictures may be finer than the measurements
      return { sheet, pen, pixels: pen.getImageData(0, 0, width, height) };
    };
    const { sheet: whole, pixels } = copy(winter);
    forget(whole);
    const guided = copy(guide);
    const { data } = pixels;
    const marks = guided.pixels.data;
    const edge = new ImageData(width, height);
    const limit = span / unit;

    for (let y = 0, i = 0; y < height; y++) {
      const below = ease((y / ratio - sky) / 110);
      for (let x = 0; x < width; x++, i += 4) {
        const across = x / scale;
        const inner = mirrored ? across : limit - across;
        // The wood thins into its own light long before the page begins.
        data[i + 3] = data[i + 3]! * remains(inner, limit, marks[i]! / 2);
        // Snow thins out before the words and never reaches them.
        edge.data[i + 3] = 255 * below * ease((inner * unit - 4) / 74);
        marks[i + 3] = marks[i + 1]!;
      }
    }
    canvas.getContext('2d')!.putImageData(pixels, 0, 0);
    guided.pen.putImageData(guided.pixels, 0, 0);
    forget(side.near, side.edge);
    side.near = guided.sheet;
    side.edge = document.createElement('canvas');
    side.edge.width = width;
    side.edge.height = height;
    side.edge.getContext('2d')!.putImageData(edge, 0, 0);
  }

  protected move(elapsed: number) {
    const living = this.mode === 'living';
    if (!living && this.snowing === 0) return false;
    this.pending += elapsed;
    if (this.pending < pace) return true;
    const dt = Math.min(.1, this.pending); // Lost time is never made up in a rush
    this.pending = 0;
    this.snowing = Math.min(1, Math.max(0, this.snowing + (living ? dt / 2.5 : -dt / .9)));
    this.time += dt;
    const { height, unit, originY } = this.layout;
    const wind = windAt(this.time * .6);
    const calm = .66 + .34 * this.activity; // Quieter beside a writer, never stopped
    const { hand } = this;
    for (const side of this.sides) for (const loose of [false, true]) depths.forEach((depth, index) => {
      const flakes = loose ? side.loose[index]! : side.flakes[index]!;
      const from = side === this.sides[0] ? 0 : this.layout.right;
      for (let n = (loose ? flakes : this.falling(side, index)).length - 1; n >= 0; n--) {
        const flake = flakes[n]!;
        const { seed, speed } = flake;
        const ground = Math.min(height + 20, originY + flake.lands * unit);
        // Each flake meets its own uneven air: it hesitates, slips sideways and goes on.
        flake.fallen += speed * (1 + drift(this.time * depth.rate * 1.7, seed) * .42) * calm * dt / (ground - sky);
        flake.x += (wind * depth.wind + drift(this.time * depth.rate, seed + 31) * depth.sway) * calm * dt / side.span;
        flake.turn += drift(this.time * .3, seed + 67) * .6 * dt;
        // A passing hand carries the air with it, and the snow follows the air.
        const felt = this.near(from + flake.x * side.span, sky + (ground - sky) * flake.fallen, 150);
        if (felt > .01) {
          flake.x += hand.vx * .34 * felt * dt / side.span;
          flake.fallen = Math.max(0, flake.fallen + hand.vy * .2 * felt * dt / (ground - sky));
          flake.turn += hand.vx * .006 * felt * dt;
        }
        if (flake.x < -.05) flake.x += 1.1;
        else if (flake.x > 1.05) flake.x -= 1.1;
        if (flake.fallen >= 1) {
          if (loose) flakes.splice(n, 1);
          else flakes[n] = this.flake(index, 0);
        }
      }
    });
    this.draw();
    return true;
  }

  protected draw() {
    const { ratio, height, unit, originY } = this.layout;
    const visible = this.reduced.matches ? 0 : this.snowing;
    for (const side of this.sides) {
      const { snow, span, near, edge } = side;
      if (!snow.width || !near || !edge) continue;
      const pen = snow.getContext('2d')!;
      const whole = () => { pen.globalAlpha = 1; pen.setTransform(1, 0, 0, 1, 0, 0); };
      whole();
      pen.globalCompositeOperation = 'source-over';
      pen.clearRect(0, 0, snow.width, snow.height);
      if (!visible) continue;
      depths.forEach(({ quiet }, depth) => {
        const strength = visible * (quiet + (1 - quiet) * this.activity);
        for (const flake of [...this.falling(side, depth), ...side.loose[depth]!]) {
          const ground = Math.min(height + 20, originY + flake.lands * unit);
          const y = sky + (ground - sky) * flake.fallen;
          pen.globalAlpha = strength * flake.light * Math.min(1, (1 - flake.fallen) * 14);
          const cos = Math.cos(flake.turn) * ratio;
          const sin = Math.sin(flake.turn) * ratio;
          pen.setTransform(cos, sin, -sin, cos, flake.x * span * ratio, y * ratio);
          pen.drawImage(this.sprites[depth]![flake.shape]!, -flake.size / 2, -flake.size / 2, flake.size, flake.size);
        }
        if (depth) return;
        whole();
        pen.globalCompositeOperation = 'destination-out';
        pen.drawImage(near, 0, 0);
        pen.globalCompositeOperation = 'source-over';
      });
      whole();
      pen.globalCompositeOperation = 'destination-in';
      pen.drawImage(edge, 0, 0);
    }
  }
}

/** An uneven fleck, not a disc: a few overlapping touches, sharper far away and blurred close to the eye. */
function sprite(size: number, depth: number, shape: number, tone: Tone) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.max(4, size);
  const pen = canvas.getContext('2d')!;
  const color = tone === 'parchment' ? '255 254 250' : ['190 202 214', '212 219 226', '224 224 219'][depth]!;
  const random = (n: number) => drift(n, shape * 13 + depth * 5 + 2);
  for (let n = 0; n < 3; n++) {
    const reach = canvas.width * (n ? .25 + random(n) * .07 : .34);
    const turn = random(n + 20) * 3;
    const toward = random(n + 40) * 3.1;
    const away = n ? canvas.width * (.08 + random(n + 60) * .05) : 0;
    pen.setTransform(Math.cos(turn), Math.sin(turn), -Math.sin(turn) * .68, Math.cos(turn) * .68,
      canvas.width / 2 + Math.cos(toward) * away, canvas.width / 2 + Math.sin(toward) * away);
    const touch = pen.createRadialGradient(0, 0, 0, 0, 0, reach);
    const core = depth === 2 ? 0 : .22;
    for (let j = 0; j <= 5; j++) touch.addColorStop(core + (1 - core) * j / 5, `rgb(${color} / ${(depth === 2 ? .5 : .85) * ease(1 - j / 5)})`);
    pen.fillStyle = touch;
    pen.fillRect(-reach, -reach, reach * 2, reach * 2);
  }
  return canvas;
}
