import {
  advance, attachedSize, baseLine, between, canopyTop, cell, centerFrom, drift, ease, groundAt, hanging, restingTilt,
  treeOrigin, trunk, windAt, type Bounds, type Leaf,
} from './maple';
import { prune, readGuide, type Guide, type Silhouette } from './silhouette';

export type SceneMode = 'off' | 'still' | 'living';
type Tone = 'parchment' | 'midnight';
type Layers = {
  tree: HTMLImageElement; far: HTMLImageElement; near: HTMLImageElement; seal: HTMLImageElement; paper: HTMLImageElement;
  guide: Guide; leaves: HTMLCanvasElement; shaded: HTMLCanvasElement;
};
type Twig = { x: number; y: number; behind: boolean; open: number; specimen: number; lean: number; seed: number; grown: number; empty: number };

const files = import.meta.glob<string>('./assets/*.webp', { query: '?url', import: 'default', eager: true });
const step = 1 / 120;
const breathing = 22; // Clear space beside the manuscript
const narrowest = 90; // Below this margin the tree is left out
const enter = 1200;
const leave = 650;
const thinking = 4;
const roomIdle = 1.45; // The writing room already waits this long before it reports a pause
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
  const image = async (layer: string, name = `${layer}-${tone}`) => {
    const element = new Image();
    element.src = files[`./assets/${name}.webp`]!;
    await element.decode();
    return element;
  };
  const [tree, far, near, sheet, seal, paper, guide] = await Promise.all([
    image('tree'), image('far'), image('near'), image('leaves'), image('seal'), image('paper'), image('guide', 'tree-reach'),
  ]);
  const copy = () => {
    const canvas = document.createElement('canvas');
    canvas.width = sheet.naturalWidth;
    canvas.height = sheet.naturalHeight;
    canvas.getContext('2d')!.drawImage(sheet, 0, 0);
    return canvas;
  };
  // The shadow side of every leaf, used as it turns away from the light.
  const shaded = copy();
  const pen = shaded.getContext('2d')!;
  pen.globalCompositeOperation = 'source-atop';
  pen.fillStyle = tone === 'midnight' ? 'rgb(20 10 8 / .62)' : 'rgb(74 24 10 / .5)';
  pen.fillRect(0, 0, shaded.width, shaded.height);
  return { tree, far, near, seal, paper, guide: readGuide(guide), leaves: copy(), shaded };
}

/**
 * Draws one painted scene behind the writing room. It reads the room's layout and state
 * but never writes to the room, and everything it animates stays inside the left margin.
 */
export class MapleScene {
  private mode: SceneMode = 'off';
  private intensity = 1;
  private paused = false;
  private tone?: Tone;
  private layers?: Layers;
  private readonly cache = new Map<Tone, Promise<Layers>>();
  private room?: HTMLElement;
  private port?: HTMLElement;
  private detach?: () => void;
  private readonly still = document.createElement('canvas');
  private readonly ridges = [document.createElement('canvas'), document.createElement('canvas')] as const;
  private ranges: HTMLCanvasElement[] = [];
  private readonly moving = document.createElement('canvas');
  private readonly reduced = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly forced = matchMedia('(forced-colors: active)');
  private readonly life = new AbortController();

  private layout = { width: 0, height: 0, left: 0, right: 0, unit: 1, originX: 0, originY: 0, ratio: 1 };
  private twigs: Twig[] = [];
  private silhouette?: Silhouette & { tone: Tone; limit: number };
  private leaves: Leaf[] = [];
  private lastTwig?: Twig;

  private frame = 0;
  private timer?: number;
  private layoutFrame = 0;
  private clearing?: number;
  private last = 0;
  private time = between(0, 600);
  private surplus = 0;
  private activity = 1;
  private stir = 0;
  private air = between(0, 4000);
  private mistAge = 0;
  private quiet = 0;
  private released = false; // Whether this pause has already had its leaf
  private sinceRelease = cooldown;
  private writing = false;
  private writingFor = 0;
  private scrolledAt = -Infinity;
  private shown = false;
  private composed = 0;

  constructor(private readonly host: HTMLElement) {
    host.append(this.still, ...this.ridges, this.moving);
    const options = { signal: this.life.signal };
    document.addEventListener('visibilitychange', this.wake, options);
    this.reduced.addEventListener('change', () => { this.settle(); this.apply(); }, options);
    this.forced.addEventListener('change', () => this.apply(), options);
  }

  /** Follow a writing room. Called again when the review shows another manuscript. */
  attach(room: HTMLElement, port: HTMLElement) {
    this.detach?.();
    this.room = room;
    this.port = port;
    const abort = new AbortController();
    const resize = new ResizeObserver(() => this.requestLayout());
    resize.observe(port);
    resize.observe(room.querySelector('.room-manuscript')!);
    const states = new MutationObserver(() => this.observe());
    states.observe(room, { attributes: true, attributeFilter: ['data-writing', 'data-solitude', 'data-atmosphere', 'data-preview'] });
    port.addEventListener('scroll', () => { this.scrolledAt = performance.now(); }, { passive: true, signal: abort.signal });
    this.detach = () => { abort.abort(); resize.disconnect(); states.disconnect(); };
    this.observe();
    this.requestLayout();
  }

  set(mode: SceneMode, intensity: number, paused: boolean) {
    if (this.mode === 'living' && mode !== 'living') this.settle();
    if (this.mode !== 'living' && mode === 'living') this.quiet = 0;
    this.mode = mode;
    this.intensity = intensity;
    this.paused = paused && mode === 'living';
    this.apply();
  }

  release() {
    if (this.mode === 'living') this.loosen();
    this.wake();
  }

  /** For the review checks. Nothing in the page reads this while it runs. */
  inspect() {
    const { width, height, left, right } = this.layout;
    return {
      mode: this.mode, tone: this.tone, shown: this.shown, ready: this.layers !== undefined, composed: this.composed,
      running: this.frame !== 0, scheduled: this.timer !== undefined, activity: this.activity, quiet: this.quiet,
      released: this.released, sinceRelease: this.sinceRelease, air: this.air, tips: this.twigs.filter((twig) => this.inView(twig)).length, width, height, left, right, time: this.time,
      leaves: this.leaves.map((leaf) => ({ ...leaf })),
    };
  }

  destroy() {
    this.life.abort();
    this.detach?.();
    this.sleep();
    cancelAnimationFrame(this.layoutFrame);
    window.clearTimeout(this.clearing);
    this.host.replaceChildren();
  }

  private observe() {
    const data = this.room!.dataset;
    const writing = data.preview ? data.preview === 'writing' : data.writing !== undefined;
    if (writing !== this.writing) {
      this.writing = writing;
      this.writingFor = 0;
      this.quiet = roomIdle;
      if (writing) this.released = false;
    }
    this.apply();
  }

  private apply() {
    const wanted = this.room?.dataset.atmosphere;
    const tone = wanted === 'parchment' || wanted === 'midnight' ? wanted : undefined;
    const allowed = this.mode !== 'off' && !this.forced.matches && this.room?.dataset.solitude === undefined;
    if (tone !== this.tone) {
      // The page has already changed color. Old paint leaves at once, so it never sits on the wrong paper.
      this.fade(false, 0);
      this.layers = undefined;
      this.tone = allowed ? tone : undefined;
      if (this.tone) this.prepare(this.tone);
    }
    const show = allowed && this.layers !== undefined;
    if (show) {
      window.clearTimeout(this.clearing);
      this.clearing = undefined;
      if (!this.still.width) this.compose();
    } else if (this.mode === 'off' && this.still.width) {
      // Give the memory back once the withdrawal has finished.
      this.clearing ??= window.setTimeout(() => {
        this.clearing = undefined;
        for (const canvas of [this.still, ...this.ridges, this.moving]) canvas.width = canvas.height = 0;
        this.silhouette = undefined;
        this.ranges = [];
      }, leave + 50);
    }
    this.fade(show, show ? enter : leave);
    this.wake();
  }

  private prepare(tone: Tone) {
    let loading = this.cache.get(tone);
    if (!loading) this.cache.set(tone, loading = load(tone));
    loading.then((layers) => {
      if (this.tone !== tone || this.life.signal.aborted) return;
      this.layers = layers;
      this.compose();
      this.apply();
    }, (error: unknown) => {
      console.error('The scene could not be prepared.', error);
      this.cache.delete(tone);
    });
  }

  private fade(show: boolean, duration: number) {
    this.shown = show;
    // A CSS transition retargets from wherever it is, so rapid changes never jump.
    this.host.style.transitionDuration = `${this.reduced.matches ? 0 : duration}ms`;
    this.host.style.opacity = String(show ? this.intensity : 0);
    if (duration === 0) void this.host.offsetWidth;
  }

  private requestLayout() {
    this.layoutFrame ||= requestAnimationFrame(() => {
      this.layoutFrame = 0;
      if (this.mode === 'off' || !this.layers) return;
      const { width, height, left, right, ratio } = this.measure();
      const old = this.layout;
      // New lines make the manuscript taller, which changes nothing here.
      if (width !== old.width || height !== old.height || left !== old.left || right !== old.right || ratio !== old.ratio) this.compose();
    });
  }

  private measure() {
    const port = this.port!;
    const frame = port.getBoundingClientRect();
    const page = this.room!.querySelector('.room-manuscript')!.getBoundingClientRect();
    const width = port.offsetWidth; // Paper continues beneath the scrollbar
    return {
      width, height: port.clientHeight,
      left: Math.max(0, page.left - frame.left - breathing),
      right: Math.min(width, page.right - frame.left + breathing),
      ratio: Math.min(window.devicePixelRatio || 1, 2),
    };
  }

  private compose() {
    const { layers, still, moving, ridges, tone } = this;
    if (!this.port || !layers || !tone) return;
    const { width, height, left, right, ratio } = this.measure();
    if (!width || !height) return;
    this.composed++;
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
      pen.drawImage(seal, width - 26 - seal.naturalWidth * size, height - 30 - seal.naturalHeight * size,
        seal.naturalWidth * size, seal.naturalHeight * size);
    }
    // Mist closes over everything before the manuscript begins. Inside its bounds nothing remains.
    this.drawMist(pen, left >= narrowest ? left : 0, right);

    if (left >= narrowest) {
      const limit = Math.round((left - 4 - originX) / unit - treeOrigin.x);
      if (this.silhouette?.limit !== limit || this.silhouette.tone !== tone) {
        this.silhouette = { ...prune(layers.tree, layers.leaves, layers.guide, limit), tone, limit };
        const former = this.twigs;
        this.twigs = this.silhouette.tips.map(({ x, y, behind, open }) => former.find((twig) => twig.x === x && twig.y === y) ?? {
          x, y, behind, open, specimen: (x * 7 + y * 3) % 9, lean: drift(x * .37, 5) * .45, seed: x + y * .61, grown: 1, empty: 0,
        });
      }
      pen.globalCompositeOperation = 'source-over';
      this.drawTree(pen);
      // Only the few pixels under the toolbar soften. The crown keeps its full outline.
      pen.globalCompositeOperation = 'destination-in';
      const top = pen.createLinearGradient(0, 62, 0, 104);
      top.addColorStop(0, 'rgb(0 0 0 / 0)');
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
    this.ranges = [];
    if (space <= 70) return;
    const size = Math.min(1.05, Math.max(.52, space * 1.75 / far.naturalWidth));
    for (const image of [far, near]) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(space * ratio);
      canvas.height = Math.round(height * ratio);
      const pen = canvas.getContext('2d')!;
      pen.scale(ratio, ratio);
      pen.imageSmoothingQuality = 'high';
      pen.drawImage(image, space - image.naturalWidth * size, height * .25, image.naturalWidth * size, image.naturalHeight * size);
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
    const lid = pen.createLinearGradient(0, 64, 0, 190);
    for (let i = 0; i <= stops; i++) lid.addColorStop(i / stops, `rgb(0 0 0 / ${ease(i / stops)})`);
    pen.globalCompositeOperation = 'destination-in';
    pen.drawImage(veil, 0, 0, width, veil.height * band);
    pen.fillStyle = lid;
    pen.fillRect(0, 0, width, height);
  }

  private drawTree(pen: CanvasRenderingContext2D) {
    const { unit, originX, originY } = this.layout;
    const tree = this.silhouette!.canvas;
    pen.drawImage(tree, originX + treeOrigin.x * unit, originY + treeOrigin.y * unit, tree.width * unit, tree.height * unit);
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

  private loosen() {
    const ready = this.twigs.filter((twig) => twig.grown === 1 && twig !== this.lastTwig && this.inView(twig));
    // Most leaves fall where there is paper behind them. Now and then one slips down behind the branches.
    const open = ready.filter(({ behind }) => !behind);
    const pool = open.length && Math.random() > .12 ? open : ready;
    // A leaf is only noticed against bare paper, so the longest clear falls are favored.
    const weight = (twig: Twig) => { const { x, y } = this.place(twig); return (Math.max(1, this.groundLine(x) - y) * twig.open ** 2) ** 2; };
    let chosen = Math.random() * pool.reduce((sum, twig) => sum + weight(twig), 0);
    const twig = pool.find((candidate) => (chosen -= weight(candidate)) <= 0) ?? pool[0];
    if (!twig || this.airborne >= 2) return;
    const { unit } = this.layout;
    const pivot = this.place(twig);
    const angle = hanging(twig.specimen, twig.lean);
    const center = centerFrom(pivot, twig.specimen, angle, attachedSize * unit);
    const near = twig.behind ? between(.84, .94) : between(.94, 1.3);
    const depth = twig.behind ? 0 : (6 + (near - .94) * 70) * unit;
    const distance = this.groundLine(center.x) + depth - center.y;
    this.leaves.push({
      specimen: twig.specimen, behind: twig.behind, phase: 'stirring', age: 0, hold: between(1.8, 2.8), pivot, ...center,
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
  private settle() {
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

  private get moves() {
    return this.shown && !document.hidden && !this.paused && !this.reduced.matches;
  }

  private sleep() {
    cancelAnimationFrame(this.frame);
    window.clearTimeout(this.timer);
    this.frame = 0;
    this.timer = undefined;
  }

  private readonly wake = () => {
    // A change of state must not cost a moving leaf its place in time.
    if (this.frame && this.moves) return;
    this.sleep();
    if (this.shown) this.draw();
    if (!this.moves) return;
    // A fresh baseline: time spent hidden or paused never reaches the scene.
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  };

  private readonly tick = () => {
    this.frame = 0;
    this.timer = undefined;
    if (!this.moves) return;
    const now = performance.now();
    const elapsed = Math.min(.6, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.environment(now, elapsed);
    this.mistAge += elapsed;
    if (this.mode === 'living') {
      this.air += elapsed;
      if (this.mistAge >= mistStep) this.drawRidges();
    }

    // Motion never catches up in a burst, but a leaf at rest still ages by the clock between slow checks.
    for (const leaf of this.leaves) if (leaf.phase === 'resting') leaf.age += Math.max(0, elapsed - .1);
    this.surplus = Math.min(.1, this.surplus + elapsed);
    const { left, height, unit } = this.layout;
    const bounds: Bounds = { left: 12, right: Math.max(12, left - 12), height, unit, ground: this.groundLine };
    const breeze = .35 + .65 * this.activity;
    while (this.surplus >= step) {
      this.surplus -= step;
      this.time += step;
      if (this.leaves.length) this.leaves = this.leaves.filter((leaf) => advance(leaf, step, this.time, breeze, bounds));
    }

    this.draw();
    const busy = this.stir > .004 || this.leaves.some(({ phase, age }) => phase !== 'resting' || age < 3) ||
      this.twigs.some(({ grown, empty }) => grown < 1 && empty >= regrowth);
    if (busy) this.frame = requestAnimationFrame(this.tick);
    // Nothing is moving, so nothing needs drawing. Look again shortly.
    else if (this.mode === 'living') this.timer = window.setTimeout(this.tick, 400);
  };

  private environment(now: number, elapsed: number) {
    if (this.writing) this.writingFor += elapsed;
    else this.quiet += elapsed;
    const target = this.writing ? (this.writingFor > 1.5 ? .12 : this.activity) : this.quiet > thinking ? 1 : this.activity;
    this.activity += (target - this.activity) * (1 - Math.exp(-elapsed / .8));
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

  private draw() {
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
        pen.drawImage(sheet, specimen * cell, 0, cell, cell, -cell / 2, -cell / 2, cell, cell);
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
      const sway = this.stir * (drift(this.time * 1.3, twig.seed) * .13 + windAt(this.time) * .08);
      const angle = hanging(twig.specimen, twig.lean) + sway;
      const size = attachedSize * unit;
      const { x, y } = centerFrom(this.place(twig), twig.specimen, angle, size);
      paint(twig.specimen, x, y, angle, restingTilt, size, ease(twig.grown));
    }
    for (const leaf of this.leaves) if (!leaf.behind) drawLeaf(leaf);
    pen.globalAlpha = 1;
  }
}
