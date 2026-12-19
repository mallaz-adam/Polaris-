import type { ExportFormat, ManuscriptRecord, PolarisBridge } from '../../shared/library-types.cjs';
import { createDraft, type ManuscriptDraft, type TextSelection } from '../writing/draft';
import { readAtmosphere, readCanvas, readPreferences, readTypography, type CanvasPreference, type Preferences } from './preferences';

declare global {
  interface Window {
    polarisDesktop?: PolarisBridge;
  }
}

/** The open page, as the library sees it. */
export type EditorLink = { collect(closing: boolean): void; retitle(title: string): void };
/** `confirmed` marks a save the writer asked for. */
export type SaveState = { kind: 'blank' | 'pending' | 'saved' | 'failed'; savedAt?: number; confirmed?: number };

const pause = 800;
const longestWait = 3000;
const retryDelay = 5000;

function desktop(): PolarisBridge {
  if (!window.polarisDesktop) throw new Error('Saving needs the Polaris desktop window.');
  return window.polarisDesktop;
}

function readSelection(value: unknown): TextSelection | undefined {
  const { anchor, focus } = (value ?? {}) as Partial<TextSelection>;
  return Number.isInteger(anchor) && Number.isInteger(focus) ? { anchor: anchor!, focus: focus! } : undefined;
}

function draftFrom(record: ManuscriptRecord, canvas: CanvasPreference): ManuscriptDraft {
  const selections = (record.selections ?? {}) as Record<string, unknown>;
  const title = readSelection(selections.title);
  const body = readSelection(selections.body);
  return {
    ...createDraft(record.id, record.title, record.body),
    typography: readTypography(record.typography),
    atmosphere: readAtmosphere(record.atmosphere),
    canvas: readCanvas(record.canvas, canvas), // Files from before Phase 08.2 hold no painting
    field: record.field === 'title' ? 'title' : 'body',
    selections: { title: title ?? { anchor: 0, focus: 0 }, body: body ?? { anchor: 0, focus: 0 } },
    scrollTop: typeof record.scrollTop === 'number' && Number.isFinite(record.scrollTop) ? record.scrollTop : 0,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    stored: true,
  };
}

/** Owns the open manuscript, its automatic saving and the remembered settings. */
export class ManuscriptLibrary {
  preferences: Preferences;
  private current: ManuscriptDraft;
  private state: SaveState;
  private readonly subscribers = new Set<() => void>();
  private editor?: EditorLink;
  private edits = 0;
  private switching = false;
  private pauseTimer?: number;
  private limitTimer?: number;
  private preferenceTimer?: number;

  constructor(opened?: { manuscript: ManuscriptRecord | null; preferences: unknown }) {
    this.preferences = readPreferences(opened?.preferences);
    this.current = opened?.manuscript ? draftFrom(opened.manuscript, this.preferences.canvas) : this.blank();
    this.state = opened?.manuscript ? { kind: 'saved', savedAt: opened.manuscript.updatedAt } : { kind: 'blank' };
  }

  subscribe = (listener: () => void) => {
    this.subscribers.add(listener);
    return () => { this.subscribers.delete(listener); };
  };
  draft = () => this.current;
  saveState = () => this.state;

  private report(state: SaveState) {
    this.state = state;
    for (const listener of this.subscribers) listener();
  }

  private blank(): ManuscriptDraft {
    return {
      ...createDraft(crypto.randomUUID()),
      typography: { ...this.preferences.typography },
      atmosphere: this.preferences.atmosphere,
      canvas: { ...this.preferences.canvas },
    };
  }

  /** The editor holds recent typing in the page. This lets a save collect it first. */
  connect(editor: EditorLink) {
    this.editor = editor;
    return () => { if (this.editor === editor) this.editor = undefined; };
  }

  /** Cheap enough for every keystroke. Saving waits for a pause, but not for long. */
  touch = (text = true) => {
    this.edits++;
    if (text) this.current.updatedAt = Date.now();
    if (this.state.kind === 'saved' || this.state.kind === 'blank') this.report({ ...this.state, kind: 'pending' });
    window.clearTimeout(this.pauseTimer);
    this.pauseTimer = window.setTimeout(this.save, pause);
    this.limitTimer ??= window.setTimeout(this.save, longestWait);
  };

  private clearTimers() {
    window.clearTimeout(this.pauseTimer);
    window.clearTimeout(this.limitTimer);
    this.pauseTimer = this.limitTimer = undefined;
  }

  private record(): ManuscriptRecord | null {
    const { id, title, body, createdAt, updatedAt, typography, atmosphere, canvas, field, selections, scrollTop, stored } = this.current;
    if (!stored && !title.trim() && !body.trim()) return null;
    return { version: 1, id, title, body, createdAt, updatedAt, typography, atmosphere, canvas, field, selections, scrollTop };
  }

  save = async (closing = false): Promise<boolean> => {
    this.clearTimers();
    this.editor?.collect(closing === true);
    const draft = this.current;
    const edits = this.edits;
    const record = this.record();
    if (!record) {
      this.report({ kind: 'blank' });
      return true;
    }
    try {
      await desktop().saveManuscript(record);
    } catch (error) {
      console.error('Polaris could not save this manuscript.', error);
      if (this.current === draft) {
        this.report({ ...this.state, kind: 'failed' });
        window.clearTimeout(this.pauseTimer);
        this.pauseTimer = window.setTimeout(this.save, retryDelay);
      }
      return false;
    }
    draft.stored = true;
    if (this.current === draft) {
      this.remember({ lastManuscript: draft.id });
      this.report({ kind: this.edits === edits ? 'saved' : 'pending', savedAt: Date.now() });
    }
    return true;
  };

  /** Ctrl+S, the Save icon and Save now. The writer asked, so the room answers. */
  confirm = async () => {
    if (await this.save() && this.state.kind === 'saved') this.report({ ...this.state, confirmed: Date.now() });
  };

  /** The window is closing. Returns false when the words could not be written. */
  close = () => {
    this.editor?.collect(true);
    const record = this.record();
    try {
      if (record) this.preferences.lastManuscript = record.id;
      return desktop().saveBeforeClose(record, this.preferences);
    } catch {
      return !record;
    }
  };

  remember(change: Partial<Preferences>) {
    this.preferences = { ...this.preferences, ...change };
    window.clearTimeout(this.preferenceTimer);
    this.preferenceTimer = window.setTimeout(() => {
      // Also written on close, so a missed write here costs nothing.
      void Promise.resolve().then(() => desktop().savePreferences(this.preferences)).catch(() => {});
    }, 300);
  }

  private replace(draft: ManuscriptDraft) {
    this.clearTimers();
    this.editor = undefined;
    this.current = draft;
    this.report(draft.stored ? { kind: 'saved', savedAt: draft.updatedAt } : { kind: 'blank' });
  }

  /** Leaves the current manuscript only once it is safely stored. */
  private async leave(next: () => Promise<ManuscriptDraft> | ManuscriptDraft) {
    if (this.switching) return true;
    this.switching = true;
    try {
      const draft = await next();
      // Typing can continue while files are read, so store again until nothing is left.
      let edits: number;
      do {
        edits = this.edits;
        if (!await this.save(true)) return false;
      } while (edits !== this.edits);
      this.replace(draft);
      if (draft.stored) this.remember({ lastManuscript: draft.id });
      return true;
    } finally {
      this.switching = false;
    }
  }

  begin() {
    return this.leave(() => {
      const origin = { anchor: 0, focus: 0 };
      return { ...this.blank(), field: 'title', selections: { title: origin, body: { ...origin } } };
    });
  }

  async reopen(id: string) {
    if (id === this.current.id) return true;
    return this.leave(async () => draftFrom(await desktop().readManuscript(id), this.preferences.canvas));
  }

  async list(query = '') {
    if (this.state.kind !== 'saved') await this.save();
    return desktop().listManuscripts(query);
  }

  async rename(id: string, title: string) {
    if (id !== this.current.id) {
      const record = await desktop().readManuscript(id);
      if (record.title !== title) await desktop().saveManuscript({ ...record, title, updatedAt: Date.now() });
      return true;
    }
    this.editor?.collect(false);
    if (this.current.title === title) return true;
    this.editor?.retitle(title);
    this.touch();
    return this.save();
  }

  /** Sets a manuscript aside. Its latest words are stored first, so a restored one is complete. */
  async discard(id: string) {
    const open = id === this.current.id;
    if (open && !await this.save(true)) return false;
    try {
      await desktop().deleteManuscript(id);
    } catch (error) {
      // Cancelling an earlier save must not leave the open words unwritten.
      if (open) this.touch(false);
      throw error;
    }
    if (open) {
      this.remember({ lastManuscript: null });
      this.replace(this.blank());
    }
    return true;
  }

  restore(id: string) {
    return desktop().restoreManuscript(id);
  }

  trash(id: string) {
    return desktop().trashManuscript(id);
  }

  /** Stores the open words first, so the copy is complete. */
  async backUp() {
    if (!await this.save()) throw new Error('The open manuscript is not saved.');
    return desktop().backUp();
  }

  async export(format: ExportFormat) {
    this.editor?.collect(false);
    return desktop().exportManuscript(this.current.title, this.current.body, format);
  }
}
