import { closeSync, fsyncSync, mkdirSync, openSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { mkdir, open, readdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import type { ArchiveEntry, ArchiveListing, ManuscriptRecord, StoredPreferences } from '../shared/library-types.cjs';

const idPattern = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const attempts = 6;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseManuscript(value: unknown): ManuscriptRecord {
  if (!isObject(value) || value.version !== 1 || typeof value.id !== 'string' || !idPattern.test(value.id) ||
      typeof value.title !== 'string' || typeof value.body !== 'string' ||
      !Number.isFinite(value.createdAt) || !Number.isFinite(value.updatedAt)) {
    throw new Error('This is not a manuscript Polaris can read.');
  }
  const { version, id, title, body, typography, atmosphere, field, selections, scrollTop } = value;
  return {
    version, id, title, body, createdAt: Number(value.createdAt), updatedAt: Number(value.updatedAt),
    typography, atmosphere, field, selections, scrollTop,
  };
}

// Antivirus and sync tools can briefly hold a file on Windows.
function isBusy(error: unknown) {
  return isObject(error) && ['EPERM', 'EACCES', 'EBUSY'].includes(String(error.code));
}

/**
 * One JSON file per manuscript. Each write goes to a temporary file, reaches the disk,
 * then replaces the previous version, so an interrupted save leaves the last one whole.
 */
export class Library {
  private sequence = 0;
  private readonly latest = new Map<string, number>();
  private readonly folder: string;
  private readonly preferences: string;

  constructor(root: string) {
    this.folder = join(root, 'Manuscripts');
    this.preferences = join(root, 'polaris-preferences.json');
    mkdirSync(this.folder, { recursive: true });
    for (const directory of [this.folder, root]) {
      for (const name of readdirSync(directory)) {
        if (/\.json\.\d+\.tmp$/.test(name)) rmSync(join(directory, name), { force: true });
      }
    }
  }

  private pathFor(id: unknown) {
    if (typeof id !== 'string' || !idPattern.test(id)) throw new Error('Unknown manuscript.');
    return join(this.folder, `${id}.json`);
  }

  private begin(path: string) {
    const turn = ++this.sequence;
    this.latest.set(path, turn);
    return { turn, temporary: `${path}.${turn}.tmp` };
  }

  private async write(path: string, value: unknown) {
    const { turn, temporary } = this.begin(path);
    try {
      await mkdir(this.folder, { recursive: true });
      const file = await open(temporary, 'w');
      try {
        await file.writeFile(JSON.stringify(value), 'utf8');
        await file.sync();
      } finally {
        await file.close();
      }
      for (let attempt = 1; ; attempt++) {
        // A newer save, or a deletion, has taken over. The check and the rename
        // share one synchronous step, so nothing can land between them.
        if (this.latest.get(path) !== turn) break;
        try {
          renameSync(temporary, path);
          return;
        } catch (error) {
          if (!isBusy(error) || attempt === attempts) throw error;
          await delay(30 * attempt);
        }
      }
      await rm(temporary, { force: true });
    } catch (error) {
      await rm(temporary, { force: true }).catch(() => {});
      throw error;
    }
  }

  private writeNow(path: string, value: unknown) {
    const { temporary } = this.begin(path);
    try {
      mkdirSync(this.folder, { recursive: true });
      const file = openSync(temporary, 'w');
      try {
        writeFileSync(file, JSON.stringify(value), 'utf8');
        fsyncSync(file);
      } finally {
        closeSync(file);
      }
      for (let attempt = 1; ; attempt++) {
        try {
          renameSync(temporary, path);
          return;
        } catch (error) {
          if (!isBusy(error) || attempt === attempts) throw error;
          Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 30 * attempt);
        }
      }
    } catch (error) {
      try { rmSync(temporary, { force: true }); } catch { /* Removed on the next launch. */ }
      throw error;
    }
  }

  async read(id: unknown) {
    const record = parseManuscript(JSON.parse(await readFile(this.pathFor(id), 'utf8')));
    if (record.id !== id) throw new Error('This manuscript file has a different identity.');
    return record;
  }

  async save(value: unknown) {
    const record = parseManuscript(value);
    await this.write(this.pathFor(record.id), record);
  }

  saveNow(value: unknown) {
    const record = parseManuscript(value);
    this.writeNow(this.pathFor(record.id), record);
  }

  async list(): Promise<ArchiveListing> {
    const ids = (await readdir(this.folder)).filter((name) => name.endsWith('.json')).map((name) => name.slice(0, -5));
    const entries: ArchiveEntry[] = [];
    let unreadable = 0;
    for (const id of ids) {
      try {
        const { title, body, updatedAt } = await this.read(id);
        entries.push({ id, title: title.trim().slice(0, 160), excerpt: body.trim().slice(0, 160), updatedAt });
      } catch {
        // Leave the file alone. It may still be repairable by hand.
        unreadable++;
      }
    }
    entries.sort((a, b) => b.updatedAt - a.updatedAt);
    return { entries, unreadable };
  }

  /** Reopens the last manuscript, or the most recent readable one. */
  async open() {
    const preferences = await this.readPreferences();
    let manuscript: ManuscriptRecord | null = null;
    try {
      manuscript = await this.read(preferences.lastManuscript);
    } catch {
      const [newest] = (await this.list()).entries;
      if (newest) manuscript = await this.read(newest.id);
    }
    return { manuscript, preferences };
  }

  /** Cancels any save still in flight, so a deleted manuscript cannot return. */
  release(id: unknown) {
    const path = this.pathFor(id);
    this.begin(path);
    return path;
  }

  private async readPreferences(): Promise<StoredPreferences> {
    try {
      const value: unknown = JSON.parse(await readFile(this.preferences, 'utf8'));
      return isObject(value) ? value : {};
    } catch {
      return {};
    }
  }

  async savePreferences(value: unknown) {
    if (!isObject(value)) throw new Error('Preferences must be an object.');
    await this.write(this.preferences, value);
  }

  savePreferencesNow(value: unknown) {
    if (!isObject(value)) throw new Error('Preferences must be an object.');
    this.writeNow(this.preferences, value);
  }
}
