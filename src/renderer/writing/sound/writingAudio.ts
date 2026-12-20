export const personalities = [
  { id: 'hush', name: 'Hush', note: 'Felt, low and calm' },
  { id: 'manuscript', name: 'Manuscript', note: 'Pen on paper' },
  { id: 'ivory', name: 'Ivory Key', note: 'A soft key press' },
  { id: 'amber', name: 'Amber Resonance', note: 'Paper and warm wood' },
] as const;

export type Personality = typeof personalities[number]['id'];
const recordings: Record<Personality, () => Promise<{ default: string }>> = {
  hush: () => import('./assets/hush.wav?inline'),
  manuscript: () => import('./assets/manuscript.wav?inline'),
  ivory: () => import('./assets/ivory.wav?inline'),
  amber: () => import('./assets/amber.wav?inline'),
};
export type SoundScope = 'writing' | 'studio';
export type SoundSettings = { enabled: boolean; personality: Personality; volume: number; pace: boolean }; // pace: quick writing sounds softer
export const soundActions = ['character', 'space', 'deletion', 'paragraph'] as const;
export type SoundAction = typeof soundActions[number];
export const defaultSound: SoundSettings = { enabled: false, personality: 'hush', volume: 32, pace: true };

const variants = 5;
const slot = .12;
const voiceLimit = 6; // Enough that even a fast run of the longest sounds loses none
const maxGain = .55;
const editSpacing = .013;
// Writing speed, from the time between two touches: unhurried at .30 s, quick at .08 s.
const unhurried = .30;
const quick = .08;
const openTone = 7200; // Hz. Quick writing is heard through a darker tone, so a fast passage becomes a murmur
const graphemes = new Intl.Segmenter();
const deletions = new Set(['deleteContentBackward', 'deleteContentForward', 'deleteWordBackward', 'deleteWordForward',
  'deleteSoftLineBackward', 'deleteSoftLineForward', 'deleteHardLineBackward', 'deleteHardLineForward']);
type SoundBank = { buffer: AudioBuffer; durations: number[] };

function actionFor(event: InputEvent): SoundAction | undefined {
  if (event.inputType === 'insertParagraph' || event.inputType === 'insertLineBreak') return 'paragraph';
  if (deletions.has(event.inputType)) return 'deletion';
  if (event.inputType !== 'insertText' || !event.data) return;
  if (event.data === ' ' || event.data === '\xA0') return 'space';
  if (/\s/u.test(event.data)) return;
  const iterator = graphemes.segment(event.data)[Symbol.iterator]();
  iterator.next();
  if (iterator.next().done) return 'character';
}

export class WritingAudio {
  private preferences: Record<SoundScope, SoundSettings>;
  private readonly subscribers = new Set<() => void>();
  private context?: AudioContext;
  private master?: GainNode;
  private tone?: BiquadFilterNode;
  private touch?: GainNode;
  private pace = 0;
  private lastTouch = -Infinity;
  private readonly banks = new Map<Personality, SoundBank>(); // Only the voices that have been chosen
  private readonly loading = new Map<Personality, Promise<void>>();
  private readonly voices = new Map<AudioBufferSourceNode, number>();
  private readonly previous = new Map<number, number>();
  private lastEdit = -Infinity;
  private revision = 0;
  private auditionTimer?: ReturnType<typeof setTimeout>;

  constructor(writing: SoundSettings = defaultSound) {
    this.preferences = { writing, studio: defaultSound };
  }

  settings(scope: SoundScope) { return this.preferences[scope]; }

  subscribe = (listener: () => void) => {
    this.subscribers.add(listener);
    return () => { this.subscribers.delete(listener); };
  };

  set(scope: SoundScope, next: SoundSettings) {
    const prior = this.settings(scope);
    this.preferences[scope] = next;
    if (!next.enabled || next.personality !== prior.personality || next.volume === 0) this.stop();
    if (next.enabled && next.volume > 0) {
      void this.prepare(next.personality);
      this.setGain(next.volume);
    }
    for (const listener of this.subscribers) listener();
  }

  private async prepare(personality: Personality) {
    try {
      if (!this.context) {
        const context = new AudioContext({ latencyHint: 'interactive' });
        const master = context.createGain();
        master.gain.value = 0;
        const touch = new GainNode(context);
        const tone = new BiquadFilterNode(context, { type: 'lowpass', frequency: openTone, Q: .5 });
        tone.connect(touch).connect(master).connect(context.destination);
        this.tone = tone;
        this.touch = touch;
        this.context = context;
        this.master = master;
      }
      const context = this.context;
      const resume = context.state === 'running' ? Promise.resolve() : context.resume();
      if (!this.loading.has(personality)) this.loading.set(personality, this.decode(context, personality));
      await Promise.all([resume, this.loading.get(personality)]);
    } catch {
      // Stale edits are never queued. The next explicit audition can retry.
      if (!this.banks.has(personality)) this.loading.delete(personality);
    }
  }

  private async decode(context: AudioContext, personality: Personality) {
    const { default: encoded } = await recordings[personality]();
    const bytes = atob(encoded.slice(encoded.indexOf(',') + 1));
    const pcm = new Uint8Array(bytes.length);
    for (let index = 0; index < bytes.length; index++) pcm[index] = bytes.charCodeAt(index);
    const buffer = await context.decodeAudioData(pcm.buffer);
    const samples = buffer.getChannelData(0);
    // A bank slot contains silence after the contact. Release the voice
    // when that contact ends so the padding doesn't steal the next sound.
    const durations = Array.from({ length: variants * soundActions.length }, (_, index) => {
      const start = Math.round(index * slot * buffer.sampleRate);
      let end = Math.round((index + 1) * slot * buffer.sampleRate);
      while (end > start && Math.abs(samples[end - 1] ?? 0) < 1 / 32768) end--;
      return Math.min(slot, (end - start) / buffer.sampleRate + .002);
    });
    if (this.context === context) this.banks.set(personality, { buffer, durations });
  }

  private setGain(volume: number) {
    if (!this.context || !this.master) return;
    const { currentTime } = this.context;
    const gain = this.master.gain;
    gain.cancelAndHoldAtTime(currentTime);
    gain.setTargetAtTime(volume / 100 * maxGain, currentTime, .003);
  }

  /** Every touch sounds at once. Only its weight and tone follow the pace, a little at a time. */
  private follow(now: number, enabled: boolean) {
    const interval = now - this.lastTouch;
    this.lastTouch = now;
    const speed = Math.min(1, Math.max(0, (unhurried - interval) / (unhurried - quick)));
    // A pause for thought starts the next sentence gently again.
    this.pace = !enabled || interval > 1.5 ? 0 : this.pace + (speed - this.pace) * .28;
    this.touch!.gain.setTargetAtTime(1 - .45 * this.pace, now, .012);
    this.tone!.frequency.setTargetAtTime(openTone * .28 ** this.pace, now, .012);
  }

  private play(settings: SoundSettings, action: SoundAction, editing: boolean) {
    const { context, master } = this;
    const sound = this.banks.get(settings.personality);
    if (!context || context.state !== 'running' || !master || !sound || !settings.volume) return;
    const now = context.currentTime;
    for (const [source, end] of this.voices) {
      if (end <= now) this.release(source);
    }
    if (this.voices.size >= voiceLimit || editing && now - this.lastEdit < editSpacing) return;

    const bank = personalities.findIndex(entry => entry.id === settings.personality);
    const actionIndex = soundActions.indexOf(action);
    const key = bank * soundActions.length + actionIndex;
    const last = this.previous.get(key);
    const variant = last === undefined ? Math.floor(Math.random() * variants)
      : (last + 1 + Math.floor(Math.random() * (variants - 1))) % variants;
    const sample = actionIndex * variants + variant;
    const duration = sound.durations[sample]!;
    const source = context.createBufferSource();
    source.buffer = sound.buffer;
    source.playbackRate.value = 1 + (Math.random() - .5) * .03; // No two touches are quite alike
    source.connect(this.tone!);
    source.onended = () => this.release(source);
    this.voices.set(source, now + duration / source.playbackRate.value);
    try {
      this.setGain(settings.volume);
      this.follow(now, settings.pace);
      source.start(now, sample * slot, duration);
      this.previous.set(key, variant);
      if (editing) this.lastEdit = now;
    } catch {
      this.release(source);
    }
  }

  async preview(scope: SoundScope, actions: readonly SoundAction[], interval: number | ((index: number) => number) = 0) {
    this.stop();
    const revision = this.revision;
    await this.prepare(this.settings(scope).personality);
    const next = (index: number) => {
      const action = actions[index];
      if (!action || this.revision !== revision) return;
      this.play(this.settings(scope), action, false);
      this.auditionTimer = index + 1 < actions.length ? setTimeout(() => next(index + 1), typeof interval === 'number' ? interval : interval(index)) : undefined;
    };
    next(0);
  }

  private release(source: AudioBufferSourceNode) {
    source.onended = null;
    source.disconnect();
    this.voices.delete(source);
  }

  stop = () => {
    this.revision++;
    clearTimeout(this.auditionTimer);
    this.auditionTimer = undefined;
    this.lastEdit = -Infinity;
    if (this.master && this.context) {
      const { currentTime } = this.context;
      this.master.gain.cancelScheduledValues(currentTime);
      this.master.gain.setValueAtTime(0, currentTime);
    }
    for (const source of this.voices.keys()) {
      source.stop();
      this.release(source);
    }
  };

  dispose = () => {
    this.stop();
    void this.context?.close().catch(() => {});
    this.master?.disconnect();
    this.tone = this.touch = undefined;
    this.context = this.master = undefined;
    this.banks.clear();
    this.loading.clear();
    this.previous.clear();
  };

  listen(root: HTMLElement, scope: SoundScope) {
    let composition: { editor: EventTarget | null; lastText?: string | null } | undefined;
    let commit: { editor: EventTarget | null; data: string } | undefined;
    const focusedEditor = (event: Event) => event.target instanceof HTMLElement
      && event.target.matches('.manuscript-field') && event.target === document.activeElement && document.hasFocus();
    const sound = (action: SoundAction) => {
      const settings = this.settings(scope);
      if (settings.enabled) {
        if (this.auditionTimer !== undefined) this.stop();
        this.play(settings, action, true);
      }
    };
    const input = (event: Event) => {
      if (!(event instanceof InputEvent) || !event.isTrusted || !focusedEditor(event)) return;
      if (composition?.editor === event.target) {
        composition.lastText = event.data;
        return;
      }
      if (event.isComposing || commit?.editor === event.target && event.data === commit.data) return;
      if (!this.settings(scope).enabled) return;
      const action = actionFor(event);
      if (action) sound(action);
    };
    const start = (event: Event) => {
      if (event.isTrusted && focusedEditor(event)) composition = { editor: event.target };
    };
    const end = (event: Event) => {
      const previousComposition = composition;
      composition = undefined;
      if (!(event instanceof CompositionEvent) || !focusedEditor(event) || previousComposition?.lastText === undefined ||
          previousComposition.editor !== event.target || !event.data) return;
      // Chromium can mark the ending event untrusted on a DevTools IME
      // commit. Require matching text from the preceding trusted edit.
      if (!event.isTrusted && event.data !== previousComposition.lastText) return;
      commit = { editor: event.target, data: event.data };
      sound('character');
      queueMicrotask(() => { commit = undefined; });
    };
    const clear = () => { composition = commit = undefined; };
    const abort = new AbortController();
    const options = { signal: abort.signal };
    root.addEventListener('input', input, options);
    root.addEventListener('compositionstart', start, options);
    root.addEventListener('compositionend', end, options);
    root.addEventListener('focusout', clear, options);
    window.addEventListener('blur', clear, options);
    return () => { abort.abort(); this.stop(); };
  }
}
