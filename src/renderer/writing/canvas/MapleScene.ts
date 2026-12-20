import {
  advance, attachedSize, baseLine, between, canopyTop, cell, centerFrom, drift, ease, groundAt, hanging, restingTilt,
  sealSize, treeOrigin, treeSize, trunk, windAt, type Bounds, type Leaf,
} from './maple';
import { breathing, forget, narrowest, PaintedScene, picture, type Measure, type Tone } from './PaintedScene';
import { prune, readGuide, type Guide, type Silhouette } from './silhouette';

type Layers = {
  tree: ImageBitmap; far: ImageBitmap; near: ImageBitmap; seal: ImageBitmap; paper: ImageBitmap;
  guide: Guide; leaves: HTMLCanvasElement; shaded: HTMLCanvasElement;
};
type Twig = { x: number; y: number; behind: boolean; open: number; specimen: number; lean: number; seed: number; grown: number; empty: number };

const step = 1 / 120;
const cooldown = 14;
const regrowth = 30;
const mistStep = .25; // Seconds between redraws of mist that moves about half a pixel a second
const mistSpan = (margin: number) => Math.min(190, margin * .5);
const mistWander = (margin: number) => Math.min(46, margin * .13);

/** Chance per second that a leaf lets go, after this many quiet seconds. The first of a pause comes sooner. */
function readiness(quiet: number, first: boolean) {
  const settled = ease((quiet - 5) / 3);
  return first ? settled * .2 * (1 + Math.max(0, quiet - 8) / 8) : settled / 26;
}

async function load(tone: Tone): Promise<Layers> {
  const image = (layer: string, name = `${layer}-${tone}`) => picture(name);
  const [tree, far, near, sheet, seal, paper, guide] = await Promise.all([
    image('tree'), image('far'), image('near'), image('leaves'), image('seal'), image('paper'), image('guide', 'tree-reach'),
  ]);
  const copy = () => {
    const canvas = document.createElement('canvas');
    canvas.width = sheet.width;
    canvas.height = sheet.height;
    canvas.getContext('2d')!.drawImage(sheet, 0, 0);
    return canvas;
  };
  // The shadow side of every leaf, used as it turns away from the light.
  const shaded = copy();
  const pen = shaded.getContext('2d')!;
  pen.globalCompositeOperation = 'source-atop';
  pen.fillStyle = tone === 'midnight' ? 'rgb(20 10 8 / .62)' : 'rgb(74 24 10 / .5)';
  pen.fillRect(0, 0, shaded.width, shaded.height);
  const leaves = copy();
  forget(sheet);
  return { tree, far, near, seal, paper, guide: readGuide(guide), leaves, shaded };
}

/** Autumn Reverie. Everything it animates stays inside the left margin. */
export class MapleScene extends PaintedScene<Layers> {
  private readonly still = document.createElement('canvas');
  private readonly ridges = [document.createElement('canvas'), document.createElement('canvas')] as const;
  private ranges: HTMLCanvasElement[] = [];
  private readonly moving = document.createElement('canvas');
  private twigs: Twig[] = [];
  private readonly fitted = document.createElement('canvas'); // The pruned tree at the size of this window
  private silhouette?: Silhouette & { tone: Tone; limit: number };
  private leaves: Leaf[] = [];
  private lastTwig?: Twig;

  private time = between(0, 600);
  private surplus = 0;
  private stir = 0;
  private mistAge = 0;
  private released = false; // Whether this pause has already had its leaf
  private sinceRelease = cooldown;

  constructor(host: HTMLElement) {
    super(host);
    host.append(...this.surfaces());
  }

  protected surfaces() {
    return [this.still, ...this.ridges, this.moving];
  }

  protected load(tone: Tone) {
    return load(tone);
  }

  protected override clear() {
    forget(this.silhouette?.canvas, this.fitted, ...this.ranges);
    this.silhouette = undefined;
    this.ranges = [];
  }

  protected override writingBegan() {
    this.released = false;
  }

  override release() {
    if (this.mode === 'living') this.loosen();
    this.wake();
  }

  override inspect() {
    return {
      ...super.inspect(), released: this.released, sinceRelease: this.sinceRelease, time: this.time,
      tips: this.twigs.filter((twig) => this.inView(twig)).length, leaves: this.leaves.map((leaf) => ({ ...leaf })),
    };
  }

  protected paint({ width, height, left, right, ratio }: Measure, layers: Layers, tone: Tone) {
    const { still, moving, ridges } = this;
    // Placed from the window alone. Changing typography prunes the tree to its new margin but never moves it.
    const margin = Math.max(0, (width - 690) / 2 - breathing);
    const unit = Math.min(.94, height * .78 / (baseLine - canopyTop));
    const originX = Math.max(34, margin * .36) - trunk * unit;
    const originY = height - baseLine * unit;
    const old = this.layout;
    const carry = ({ x, y }: { x: number; y: number }) => ({
      x: Math.min(left - 12, (x - old.originX) / old.unit * unit + originX),
      y: (y - old.originY) / old.unit * unit + originY,
    });
    for (const leaf of this.leaves) {
      leaf.startY = carry({ x: 0, y: leaf.startY }).y;
      leaf.pivot = carry(leaf.pivot);
      Object.assign(leaf, carry(leaf));
    }
    if (left < narrowest) this.leaves = [];
    this.layout = { width, height, left, right, unit, ratio, originX, originY };

    const far = width - right;
    for (const [canvas, span] of [[still, width], [moving, left], [ridges[0], far], [ridges[1], far]] as const) {
      canvas.width = Math.round(span * ratio);
      canvas.height = Math.round(height * ratio);
      canvas.style.width = `${span}px`;
      canvas.style.height = `${height}px`;
      if (canvas !== still && canvas !== moving) canvas.style.left = `${right}px`;
    }
    const pen = still.getContext('2d')!;
    pen.scale(ratio, ratio);
    pen.imageSmoothingQuality = 'high';
    const { seal, paper } = layers;

    // Aged paper gathers toward the outer edges, as it does on the original sheet.
    const night = tone === 'midnight';
    const side = Math.max(left, far, 1);
    for (const [from, to] of [[0, side * 1.15], [width, width - side * 1.15]] as const) {
      const wash = pen.createLinearGradient(from, 0, to, 0);
      for (const [at, strength] of [[0, 1], [.35, .62], [.7, .2], [1, 0]] as const) {
        wash.addColorStop(at, `rgb(${night ? '98 62 36' : '214 170 98'} / ${strength * (night ? .12 : .20)})`);
      }
      pen.fillStyle = wash;
      pen.fillRect(0, 0, width, height);
    }
    pen.save();
    pen.globalAlpha = night ? .5 : .6;
    pen.scale(.62, .62);
    pen.fillStyle = pen.createPattern(paper, 'repeat')!;
    pen.fillRect(0, 0, width / .62, height / .62);
    pen.restore();

    if (far > 130) {
      const size = Math.min(.62, unit * .56);
      pen.drawImage(seal, width - 26 - sealSize.width * size, height - 30 - sealSize.height * size,
        sealSize.width * size, sealSize.height * size);
    }
    // Mist closes over everything before the manuscript begins. Inside its bounds nothing remains.
    this.drawMist(pen, left >= narrowest ? left : 0, right);

    if (left >= narrowest) {
      const limit = Math.round((left - 4 - originX) / unit - treeOrigin.x);
      if (this.silhouette?.limit !== limit || this.silhouette.tone !== tone) {
        forget(this.silhouette?.canvas);
        this.silhouette = { ...prune(layers.tree, layers.leaves, layers.guide, limit), tone, limit };
        const former = this.twigs;
        this.twigs = this.silhouette.tips.map(({ x, y, behind, open }) => former.find((twig) => twig.x === x && twig.y === y) ?? {
          x, y, behind, open, specimen: (x * 7 + y * 3) % 9, lean: drift(x * .37, 5) * .45, seed: x + y * .61, grown: 1, empty: 0,
        });
      }
      this.fitTree();
      pen.globalCompositeOperation = 'source-over';
      this.drawTree(pen);
      // Only the few pixels under the toolbar soften. The crown keeps its full outline.
      pen.globalCompositeOperation = 'destination-in';
      const top = pen.createLinearGradient(0, 8, 0, 120);
      top.addColorStop(0, 'rgb(0 0 0 / .8)');
      top.addColorStop(1, 'rgb(0 0 0 / 1)');
      pen.fillStyle = top;
      pen.fillRect(0, 0, width, height);
    }
    this.composeRidges();
    this.draw();
  }

  /** Both distances, already faded toward the manuscript. Only the mist over them changes later. */
  private composeRidges() {
    const { width, height, right, ratio } = this.layout;
    const { far, near } = this.layers!;
    const space = width - right;
    forget(...this.ranges);
    this.ranges = [];
    if (space <= 70) return;
    const size = Math.min(1.05, Math.max(.52, space * 1.75 / far.width));
    for (const image of [far, near]) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(space * ratio);
      canvas.height = Math.round(height * ratio);
      const pen = canvas.getContext('2d')!;
      pen.scale(ratio, ratio);
      pen.imageSmoothingQuality = 'high';
      pen.drawImage(image, space - image.width * size, height * .25, image.width * size, image.height * size);
      const veil = pen.createLinearGradient(Math.min(40, space * .12), 0, Math.min(300, space * .82), 0);
      for (let i = 0; i <= 7; i++) veil.addColorStop(i / 7, `rgb(0 0 0 / ${ease(i / 7)})`);
      pen.globalCompositeOperation = 'destination-in';
      pen.fillStyle = veil;
      pen.fillRect(0, 0, space, height);
      this.ranges.push(canvas);
    }
    this.drawRidges();
  }

  /** Mist thins the paint it crosses, so it always has the color of the paper. The mountains never move. */
  private drawRidges() {
    this.mistAge = 0;
    const { width, height, right, ratio } = this.layout;
    const space = width - right;
    this.ranges.forEach((range, distance) => {
      const pen = this.ridges[distance]!.getContext('2d')!;
      pen.setTransform(1, 0, 0, 1, 0, 0);
      pen.globalCompositeOperation = 'copy';
      pen.drawImage(range, 0, 0);
      pen.globalCompositeOperation = 'destination-out';
      const size = Math.min(1.05, Math.max(.52, space * 1.75 / 570));
      for (let i = 0; i < 5; i++) {
        const seed = distance * 20 + i * 3;
        // Each bank wanders for itself, taking roughly a minute and a half to come and go.
        const x = space * (.12 + i * .22) + drift(this.air / 46, seed + 1) * 38 * size;
        const y = height * .25 + (distance ? 232 + (i % 2) * 22 : 128 + i * 13) * size + drift(this.air / 61, seed + 2) * 5;
        const density = (distance ? .34 : .5) * (.75 + drift(this.air / 53, seed) * .25);
        pen.setTransform(ratio, 0, 0, ratio * .24, x * ratio, y * ratio);
        const radius = (105 + (i * 37 % 50)) * size;
        const bank = pen.createRadialGradient(0, 0, 0, 0, 0, radius);
        for (let j = 0; j <= 5; j++) bank.addColorStop(j / 5, `rgb(0 0 0 / ${density * ease(1 - j / 5)})`);
        pen.fillStyle = bank;
        pen.fillRect(-radius, -radius, radius * 2, radius * 2);
      }
    });
  }

  private drawMist(pen: CanvasRenderingContext2D, left: number, right: number) {
    const { width, height } = this.layout;
    const far = width - right > 70 ? width - right : 0;
    const band = 3;
    const stops = 7;
    const veil = document.createElement('canvas');
    veil.width = Math.ceil(width);
    veil.height = Math.ceil(height / band);
    const mist = veil.getContext('2d')!;
    for (let row = 0; row < veil.height; row++) {
      // The edge wanders like real mist. It only ever wanders away from the manuscript.
      const y = row * band;
      const wander = (seed: number) => (1 + drift(y / 150, seed) * .7 + drift(y / 47, seed + 1) * .3) / 2;
      const edge = mist.createLinearGradient(0, 0, width, 0);
      const add = (x: number, alpha: number) => edge.addColorStop(Math.min(1, Math.max(0, x / width)), `rgb(0 0 0 / ${alpha})`);
      const nearEnd = left - wander(21) * mistWander(left);
      const nearSpan = mistSpan(left);
      const farEnd = right + wander(34) * Math.min(60, far * .25);
      const farSpan = Math.min(260, far * .7);
      for (let i = 0; i <= stops; i++) add(nearEnd - nearSpan * (1 - i / stops), left ? 1 - ease(i / stops) : 0);
      for (let i = 0; i <= stops; i++) add(farEnd + farSpan * (i / stops), far ? ease(i / stops) : 0);
      mist.fillStyle = edge;
      mist.fillRect(0, row, width, 1);
    }
    const lid = pen.createLinearGradient(0, 8, 0, 158);
    for (let i = 0; i <= stops; i++) lid.addColorStop(i / stops, `rgb(0 0 0 / ${.8 + .2 * ease(i / stops)})`);
    pen.globalCompositeOperation = 'destination-in';
    pen.drawImage(veil, 0, 0, width, veil.height * band);
    pen.fillStyle = lid;
    pen.fillRect(0, 0, width, height);
  }

  private drawTree(pen: CanvasRenderingContext2D) {
    pen.save();
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.drawImage(this.fitted, 0, 0);
    pen.restore();
  }

  /** Scales the fine picture to the window once, in ordinary memory. Only the finished copy goes to the graphics card. */
  private fitTree() {
    const { fitted, layout: { unit, ratio, originX, originY, left, height } } = this;
    const draft = document.createElement('canvas');
    draft.width = fitted.width = Math.round(left * ratio);
    draft.height = fitted.height = Math.round(height * ratio);
    const pen = draft.getContext('2d', { willReadFrequently: true })!;
    pen.scale(ratio, ratio);
    pen.imageSmoothingQuality = 'high';
    pen.drawImage(this.silhouette!.canvas, originX + treeOrigin.x * unit, originY + treeOrigin.y * unit, treeSize.width * unit, treeSize.height * unit);
    fitted.getContext('2d')!.drawImage(draft, 0, 0);
    forget(draft);
  }

  private place({ x, y }: { x: number; y: number }) {
    const { unit, originX, originY } = this.layout;
    return { x: originX + x * unit, y: originY + y * unit };
  }

  private readonly groundLine = (x: number) => {
    const { unit, originX, originY } = this.layout;
    return originY + groundAt((x - originX) / unit) * unit;
  };

  /** A leaf is clear over open paper and only dissolves in the last steps before the manuscript. */
  private clarity(x: number) {
    return ease((this.layout.left - 8 - x) / 18);
  }

  /** Only tips in full view carry a loose leaf. */
  private inView(twig: Twig) {
    const { x, y } = this.place(twig);
    const { left, height } = this.layout;
    return left >= narrowest && x > 12 && x < left - 26 && y > 112 && y < height - 40;
  }

  private get airborne() {
    return this.leaves.filter(({ phase }) => phase === 'falling' || phase === 'stirring').length;
  }

  /** Touched foliage lets go of the leaf nearest the hand. */
  protected override touch(x: number, y: number) {
    if (x < this.layout.left) this.loosen({ x, y });
  }

  private loosen(at?: { x: number; y: number }) {
    const ready = this.twigs.filter((twig) => twig.grown === 1 && (at || twig !== this.lastTwig) && this.inView(twig));
    // Most leaves fall where there is paper behind them. Now and then one slips down behind the branches.
    const open = ready.filter(({ behind }) => !behind);
    const pool = open.length && Math.random() > .12 ? open : ready;
    // A leaf is only noticed against bare paper, so the longest clear falls are favored.
    const weight = (twig: Twig) => { const { x, y } = this.place(twig); return (Math.max(1, this.groundLine(x) - y) * twig.open ** 2) ** 2; };
    let chosen = Math.random() * pool.reduce((sum, twig) => sum + weight(twig), 0);
    const away = (twig: Twig) => { const { x, y } = this.place(twig); return Math.hypot(x - at!.x, y - at!.y); };
    const twig = at ? ready.sort((a, b) => away(a) - away(b))[0] : pool.find((candidate) => (chosen -= weight(candidate)) <= 0) ?? pool[0];
    if (!twig || this.airborne >= (at ? 5 : 2)) return;
    const { unit } = this.layout;
    const pivot = this.place(twig);
    const angle = hanging(twig.specimen, twig.lean);
    const center = centerFrom(pivot, twig.specimen, angle, attachedSize * unit);
    const near = twig.behind ? between(.84, .94) : between(.94, 1.3);
    const depth = twig.behind ? 0 : (6 + (near - .94) * 70) * unit;
    const distance = this.groundLine(center.x) + depth - center.y;
    this.leaves.push({
      specimen: twig.specimen, behind: twig.behind, phase: 'stirring', age: 0, hold: at ? between(.35, .7) : between(1.8, 2.8), pivot, ...center,
      vx: 0, vy: 0, angle, spin: 0, tilt: restingTilt, roll: 0,
      // Average sink stays close to the terminal speed, so this sets how long the descent takes.
      speed: Math.min(38, Math.max(13, distance / between(10.5, 15) * (.86 + near * .14))),
      near, shade: Math.random() * .22,
      scale: attachedSize, restAngle: angle, startY: center.y, landing: 0, depth, seed: between(0, 900), opacity: between(.9, 1),
    });
    twig.grown = 0;
    twig.empty = 0;
    this.lastTwig = twig;
    this.sinceRelease = 0;
    this.released = true;
  }

  /** Leaving Living: anything in the air dissolves where it is, and the twigs fill again. */
  protected override settle() {
    for (const leaf of this.leaves) {
      if (leaf.phase === 'fading') continue;
      leaf.phase = 'fading';
      leaf.age = 0;
    }
    for (const twig of this.twigs) twig.empty = Math.max(twig.empty, regrowth);
    if (this.reduced.matches) {
      this.leaves = [];
      for (const twig of this.twigs) twig.grown = 1;
    }
  }

  protected move(elapsed: number, now: number) {
    this.environment(now, elapsed);
    this.mistAge += elapsed;
    if (this.mode === 'living' && this.mistAge >= mistStep) this.drawRidges();

    // Motion never catches up in a burst, but a leaf at rest still ages by the clock between slow checks.
    for (const leaf of this.leaves) if (leaf.phase === 'resting') leaf.age += Math.max(0, elapsed - .1);
    this.surplus = Math.min(.1, this.surplus + elapsed);
    const { left, height, unit } = this.layout;
    const bounds: Bounds = { left: 12, right: Math.max(12, left - 12), height, unit, ground: this.groundLine };
    const breeze = .35 + .65 * this.activity;
    while (this.surplus >= step) {
      this.surplus -= step;
      this.time += step;
      if (this.leaves.length) this.leaves = this.leaves.filter((leaf) => {
        // A passing hand moves the air, and a falling leaf goes with it.
        const felt = leaf.phase === 'falling' ? this.near(leaf.x, leaf.y, 150) : 0;
        if (felt > .01) {
          leaf.vx += this.hand.vx * 1.5 * felt * step;
          leaf.vy += Math.max(-60, this.hand.vy) * .8 * felt * step;
          leaf.roll += this.hand.vx * .012 * felt * step;
        }
        return advance(leaf, step, this.time, breeze, bounds);
      });
    }

    this.draw();
    return this.stir > .004 || this.hand.warm > .02 || this.leaves.some(({ phase, age }) => phase !== 'resting' || age < 3) ||
      this.twigs.some(({ grown, empty }) => grown < 1 && empty >= regrowth);
  }

  private environment(now: number, elapsed: number) {
    const stirring = this.leaves.some(({ phase }) => phase === 'stirring');
    this.stir += (Number(stirring) - this.stir) * (1 - Math.exp(-elapsed / (stirring ? .7 : 1.6)));
    this.sinceRelease += elapsed;
    for (const twig of this.twigs) {
      if (twig.grown === 1) continue;
      twig.empty += elapsed;
      if (twig.empty < regrowth) continue;
      if (twig.grown === 0) {
        twig.specimen = Math.floor(Math.random() * 9);
        twig.lean = between(-.45, .45);
      }
      twig.grown = Math.min(1, twig.grown + elapsed / 7);
    }
    if (this.mode !== 'living') return;
    // No leaf lets go while the writer is writing or moving through the page. Nothing is owed afterwards.
    if (this.writing || now - this.scrolledAt < 1200 || this.sinceRelease < cooldown) return;
    const chance = readiness(this.quiet, !this.released) * (this.airborne ? .12 : 1);
    if (Math.random() < 1 - Math.exp(-elapsed * chance)) this.loosen();
  }

  protected draw() {
    const { moving, layers, layout: { ratio, unit, left } } = this;
    if (!layers || !moving.width) return;
    const pen = moving.getContext('2d')!;
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, moving.width, moving.height);
    if (left < narrowest) return;
    pen.imageSmoothingQuality = 'high';
    const paint = (specimen: number, x: number, y: number, angle: number, tilt: number, size: number, opacity: number, shade = 0) => {
      const face = Math.cos(tilt);
      const turned = 1 - Math.abs(face);
      pen.setTransform(ratio, 0, 0, ratio, x * ratio, y * ratio);
      // The fold axis wanders with the leaf, so edge-on never means one fixed direction.
      const axis = angle * .35;
      pen.rotate(axis);
      pen.scale(size, size * Math.max(.1, Math.abs(face)) * (face < 0 ? -1 : 1));
      pen.rotate(angle - axis);
      for (const [sheet, alpha] of [[layers.leaves, 1], [layers.shaded, Math.min(1, shade + turned)]] as const) {
        pen.globalAlpha = opacity * alpha;
        pen.drawImage(sheet, specimen * sheet.height, 0, sheet.height, sheet.height, -cell / 2, -cell / 2, cell, cell);
      }
    };
    const drawLeaf = (leaf: Leaf) => {
      // The part of a step not yet simulated, so movement is even at any refresh rate.
      const ahead = leaf.phase === 'falling' ? this.surplus : 0;
      const x = leaf.x + leaf.vx * ahead;
      paint(leaf.specimen, x, leaf.y + leaf.vy * ahead, leaf.angle + leaf.spin * ahead, leaf.tilt + leaf.roll * ahead,
        leaf.scale * unit, leaf.opacity * this.clarity(x), leaf.shade);
    };

    const hidden = this.leaves.filter(({ behind }) => behind);
    if (hidden.length) {
      hidden.forEach(drawLeaf);
      // The painted tree itself hides whatever passes behind it.
      pen.setTransform(ratio, 0, 0, ratio, 0, 0);
      pen.globalAlpha = 1;
      pen.globalCompositeOperation = 'destination-out';
      this.drawTree(pen);
      pen.globalCompositeOperation = 'source-over';
    }
    for (const twig of this.twigs) {
      if (twig.grown <= 0 || twig.behind || !this.inView(twig)) continue;
      const at = this.place(twig);
      const sway = this.stir * (drift(this.time * 1.3, twig.seed) * .13 + windAt(this.time) * .08)
        + this.near(at.x, at.y, 130) * (drift(this.time * 2.2, twig.seed) * .3 + Math.max(-.4, Math.min(.4, this.hand.vx * .0012)));
      const angle = hanging(twig.specimen, twig.lean) + sway;
      const size = attachedSize * unit;
      const { x, y } = centerFrom(at, twig.specimen, angle, size);
      paint(twig.specimen, x, y, angle, restingTilt, size, ease(twig.grown));
    }
    for (const leaf of this.leaves) if (!leaf.behind) drawLeaf(leaf);
    pen.globalAlpha = 1;
  }
}
