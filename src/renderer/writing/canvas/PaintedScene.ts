import { ease } from './maple';
import { forget } from './pictures';

export { forget, picture } from './pictures';
export type SceneMode = 'off' | 'still' | 'living';
export type Tone = 'parchment' | 'midnight';
export type Measure = { width: number; height: number; left: number; right: number; ratio: number };

export const breathing = 22; // Clear space beside the manuscript
export const narrowest = 90; // Below this margin a landscape is left out
const enter = 1200;
const leave = 650;
const thinking = 4;
const noticed = 1.5; // Seconds a resting hand is still felt
const roomIdle = 1.45; // The writing room already waits this long before it reports a pause

/**
 * How much paint remains this far from the page. It thins evenly across most of the margin and is gone before the
 * manuscript begins, so the page behind the words keeps one plain color.
 */
export function remains(inner: number, across: number, need: number) {
  return ease((inner - 10 - need * .16) / Math.max(70, across * .94));
}

/**
 * The life of one painted scene behind the writing room: when it loads, shows, rests and withdraws.
 * It reads the room's layout and state but never writes to the room.
 */
export abstract class PaintedScene<Layers> {
  protected mode: SceneMode = 'off';
  private intensity = 1;
  private paused = false;
  protected tone?: Tone;
  protected layers?: Layers;
  private readonly cache = new Map<Tone, Promise<Layers>>();
  /** The writer's hand over the painting, in window pixels. `warm` fades in and out with its presence. */
  protected readonly hand = { x: 0, y: 0, vx: 0, vy: 0, warm: 0 };
  private handAt = -Infinity;
  private corner = { x: 0, y: 0 };
  private room?: HTMLElement;
  private port?: HTMLElement;
  private detach?: () => void;
  protected readonly reduced = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly forced = matchMedia('(forced-colors: active)');
  private readonly life = new AbortController();

  protected layout = { width: 0, height: 0, left: 0, right: 0, unit: 1, originX: 0, originY: 0, ratio: 1 };
  private frame = 0;
  private timer?: number;
  private layoutFrame = 0;
  private clearing?: number;
  private last = 0;
  protected activity = 1;
  protected air = Math.random() * 4000;
  protected quiet = 0;
  protected writing = false;
  private writingFor = 0;
  protected scrolledAt = -Infinity;
  private shown = false;
  private painted = false;
  private composed = 0;

  constructor(private readonly host: HTMLElement) {
    const options = { signal: this.life.signal };
    document.addEventListener('visibilitychange', this.wake, options);
    this.reduced.addEventListener('change', () => { this.settle(); this.apply(); }, options);
    this.forced.addEventListener('change', () => this.apply(), options);
  }

  protected abstract surfaces(): HTMLCanvasElement[];
  protected abstract load(tone: Tone): Promise<Layers>;
  /** Paints everything for a new size or atmosphere. */
  protected abstract paint(measure: Measure, layers: Layers, tone: Tone): void;
  /** Advances by the elapsed seconds and draws. Returns whether the next frame is needed too. */
  protected abstract move(elapsed: number, now: number): boolean;
  protected abstract draw(): void;
  protected clear() {}
  protected settle() {}
  protected writingBegan() {}
  release() {}
  /** A click on the painting itself, in window pixels. */
  protected touch(_x: number, _y: number) {}

  /** How near the hand is to a place: 1 at the hand, 0 from `reach` away. */
  protected near(x: number, y: number, reach: number) {
    const { hand } = this;
    return hand.warm < .01 ? 0 : hand.warm * ease(1 - Math.hypot(x - hand.x, y - hand.y) / reach);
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
    const listen = { passive: true, signal: abort.signal };
    port.addEventListener('pointermove', (event) => this.feel(event), listen);
    port.addEventListener('pointerdown', (event) => {
      if (event.button === 0 && this.feel(event)) this.touch(this.hand.x, this.hand.y);
    }, listen);
    port.addEventListener('pointerleave', () => { this.handAt = -Infinity; }, listen);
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

  /** For the review checks. Nothing in the page reads this while it runs. */
  inspect() {
    const { width, height, left, right } = this.layout;
    return {
      mode: this.mode, tone: this.tone, shown: this.shown, ready: this.layers !== undefined, composed: this.composed,
      running: this.frame !== 0, scheduled: this.timer !== undefined, activity: this.activity, quiet: this.quiet,
      air: this.air, width, height, left, right,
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
      this.host.toggleAttribute('data-writing', writing);
      if (writing) this.writingBegan();
    }
    this.apply();
  }

  /** Follows the hand while it is over the painting. Beside a writer at work the scene does not answer. */
  private feel(event: PointerEvent) {
    const { hand, layout: { left, right } } = this;
    const x = event.clientX - this.corner.x;
    const y = event.clientY - this.corner.y;
    const over = this.moves && this.mode === 'living' && !this.writing && (x < left || x > right) && y > 0
      && !(event.target instanceof Element && event.target.closest('button, input, .room-tools, .welcome, .manuscript-field'));
    if (!over) {
      this.handAt = -Infinity;
      return false;
    }
    const now = performance.now();
    const since = (now - this.handAt) / 1000;
    const fresh = since > .25;
    const speed = (moved: number, before: number) => fresh ? 0 : before * .6 + Math.max(-900, Math.min(900, moved / Math.max(.008, since))) * .4;
    Object.assign(hand, { vx: speed(x - hand.x, hand.vx), vy: speed(y - hand.y, hand.vy), x, y });
    this.handAt = now;
    this.wake();
    return true;
  }

  private apply() {
    const wanted = this.room?.dataset.atmosphere;
    // Every dark page shares the night version of a painting.
    const tone: Tone | undefined = wanted === 'parchment' ? wanted : wanted ? 'midnight' : undefined;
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
      if (!this.painted) this.compose();
    } else if (this.mode === 'off' && this.painted) {
      // Give the memory back once the withdrawal has finished.
      this.clearing ??= window.setTimeout(() => {
        this.clearing = undefined;
        this.painted = false;
        for (const canvas of this.surfaces()) canvas.width = canvas.height = 0;
        this.clear();
        // The pictures themselves go too. Choosing the scene again reads them from disk.
        for (const tone of [...this.cache.keys()]) this.drop(tone);
        this.layers = this.tone = undefined;
      }, leave + 50);
    }
    this.fade(show, show ? enter : leave);
    this.wake();
  }

  private prepare(tone: Tone) {
    let loading = this.cache.get(tone);
    if (!loading) this.cache.set(tone, loading = this.load(tone));
    loading.then((layers) => {
      if (this.tone !== tone || this.life.signal.aborted) return;
      for (const other of this.cache.keys()) if (other !== tone) this.drop(other);
      this.layers = layers;
      this.compose();
      this.apply();
    }, (error: unknown) => {
      console.error('The scene could not be prepared.', error);
      this.cache.delete(tone);
    });
  }

  private drop(tone: Tone) {
    this.cache.get(tone)?.then((layers) => forget(...Object.values(layers as object)), () => {});
    this.cache.delete(tone);
  }

  private fade(show: boolean, duration: number) {
    this.shown = show;
    this.host.toggleAttribute('data-shown', show);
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

  private measure(): Measure {
    const port = this.port!;
    const frame = port.getBoundingClientRect();
    this.corner = { x: frame.left, y: frame.top };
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
    const { layers, tone } = this;
    if (!this.port || !layers || !tone) return;
    const measure = this.measure();
    if (!measure.width || !measure.height) return;
    this.composed++;
    this.painted = true;
    this.paint(measure, layers, tone);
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

  protected readonly wake = () => {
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
    if (this.writing) this.writingFor += elapsed;
    else this.quiet += elapsed;
    const target = this.writing ? (this.writingFor > 1.5 ? .12 : this.activity) : this.quiet > thinking ? 1 : this.activity;
    this.activity += (target - this.activity) * (1 - Math.exp(-elapsed / .8));
    if (this.mode === 'living') this.air += elapsed;
    const { hand } = this;
    const present = !this.writing && now - this.handAt < noticed * 1000;
    hand.warm += (Number(present) - hand.warm) * (1 - Math.exp(-elapsed / (present ? .25 : .7)));
    hand.vx *= Math.exp(-elapsed / .18);
    hand.vy *= Math.exp(-elapsed / .18);

    if (this.move(elapsed, now)) this.frame = requestAnimationFrame(this.tick);
    // Nothing is moving, so nothing needs drawing. Look again shortly.
    else if (this.mode === 'living') this.timer = window.setTimeout(this.tick, 400);
  };
}
