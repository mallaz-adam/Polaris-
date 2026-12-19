import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { copyFile, cp, mkdir, open, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, join, relative, sep } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import type { ArchiveEntry, ArchiveListing, ManuscriptRecord, StoredPreferences } from '../shared/library-types.cjs';

const idPattern = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const attempts = 6;
const backupNote = (folder: string) => `Polaris backup

Manuscripts holds one file for each piece of writing. Manuscripts\\Deleted holds the ones in Recently deleted.

To bring writings back:
1. Close Polaris.
2. Copy the files from Manuscripts in this backup into:
   ${folder}
3. Open Polaris. They appear in the Archive.

If Windows asks to replace a file, the version already on the computer may be newer.
`;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseManuscript(value: unknown): ManuscriptRecord {
  if (!isObject(value) || value.version !== 1 || typeof value.id !== 'string' || !idPattern.test(value.id) ||
      typeof value.title !== 'string' || typeof value.body !== 'string' ||
      !Number.isFinite(value.createdAt) || !Number.isFinite(value.updatedAt)) {
    throw new Error('This is not a manuscript Polaris can read.');
  }
  const { version, id, title, body, typography, atmosphere, canvas, field, selections, scrollTop } = value;
  return {
    version, id, title, body, createdAt: Number(value.createdAt), updatedAt: Number(value.updatedAt),
    typography, atmosphere, canvas, field, selections, scrollTop,
  };
}

// Antivirus and sync tools can briefly hold a file on Windows.
function isBusy(error: unknown) {
  return isObject(error) && ['EPERM', 'EACCES', 'EBUSY'].includes(String(error.code));
}

/** Accents, vowel marks and capitals do not matter when searching. */
function plain(text: string) {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
}

/**
 * One JSON file per manuscript. Each write goes to a temporary file, reaches the disk,
 * then replaces the previous version, so an interrupted save leaves the last one whole.
 */
export class Library {
  private sequence = 0;
  private readonly latest = new Map<string, number>();
  private readonly folder: string;
  private readonly deleted: string;
  private readonly preferences: string;

  constructor(root: string) {
    this.folder = join(root, 'Manuscripts');
    this.deleted = join(this.folder, 'Deleted');
    this.preferences = join(root, 'polaris-preferences.json');
    mkdirSync(this.folder, { recursive: true });
    for (const directory of [this.folder, root]) {
      for (const name of readdirSync(directory)) {
        if (/\.json\.\d+\.tmp$/.test(name)) rmSync(join(directory, name), { force: true });
      }
    }
  }

  private pathFor(id: unknown, folder = this.folder) {
    if (typeof id !== 'string' || !idPattern.test(id)) throw new Error('Unknown manuscript.');
    return join(folder, `${id}.json`);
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

  async read(id: unknown, folder = this.folder) {
    const record = parseManuscript(JSON.parse(await readFile(this.pathFor(id, folder), 'utf8')));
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

  private async scan(folder: string, query: string) {
    const names = await readdir(folder).catch((error: unknown) => {
      if (folder === this.deleted && isObject(error) && error.code === 'ENOENT') return [];
      throw error;
    });
    const sought = plain(query.trim());
    const entries: ArchiveEntry[] = [];
    let unreadable = 0;
    for (const name of names.filter((file) => file.endsWith('.json'))) {
      const id = name.slice(0, -5);
      try {
        const { title, body, createdAt, updatedAt } = await this.read(id, folder);
        if (sought && !plain(`${title}\n${body}`).includes(sought)) continue;
        entries.push({ id, title: title.trim().slice(0, 160), excerpt: body.trim().slice(0, 160), createdAt, updatedAt });
      } catch {
        // Leave the file alone. It may still be repairable by hand.
        unreadable++;
      }
    }
    entries.sort((a, b) => b.updatedAt - a.updatedAt);
    return { entries, unreadable };
  }

  async list(query: unknown = ''): Promise<ArchiveListing> {
    const sought = typeof query === 'string' ? query : '';
    const { entries, unreadable } = await this.scan(this.folder, sought);
    const deleted = await this.scan(this.deleted, sought);
    return { entries, deleted: deleted.entries, unreadable: unreadable + deleted.unreadable };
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

  private async move(from: string, to: string) {
    for (let attempt = 1; ; attempt++) {
      // Checked together with the rename, so neither copy can replace the other.
      if (existsSync(to)) throw new Error('A manuscript with this identity is already there.');
      try {
        renameSync(from, to);
        return;
      } catch (error) {
        if (!isBusy(error) || attempt === attempts) throw error;
        await delay(30 * attempt);
      }
    }
  }

  /** Sets a manuscript aside, whole. Cancels any save still in flight, so it cannot return by itself. */
  async discard(id: unknown) {
    const path = this.pathFor(id);
    this.begin(path);
    await mkdir(this.deleted, { recursive: true });
    await this.move(path, this.pathFor(id, this.deleted));
  }

  async restore(id: unknown) {
    await this.move(this.pathFor(id, this.deleted), this.pathFor(id));
  }

  /** Copies every writing, and the preferences, into a new dated folder. Returns that folder's name. */
  async backup(target: string) {
    const inside = relative(this.folder, target);
    if (!inside || (inside !== '..' && !inside.startsWith(`..${sep}`) && !/^[a-z]:/i.test(inside))) throw new Error('A backup belongs outside the library.');
    const now = new Date();
    const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString();
    const destination = join(target, `Polaris Backup ${local.slice(0, 19).replace('T', ' ').replaceAll(':', '.')}`);
    await mkdir(destination); // Never reuses an earlier backup
    try {
      await cp(this.folder, join(destination, 'Manuscripts'), { recursive: true, filter: (path) => !path.endsWith('.tmp') });
      if (existsSync(this.preferences)) await copyFile(this.preferences, join(destination, basename(this.preferences)));
      await writeFile(join(destination, 'Read me.txt'), backupNote(this.folder).replace(/\n/g, '\r\n'), 'utf8');
    } catch (error) {
      await rm(destination, { recursive: true, force: true }).catch(() => {});
      throw error;
    }
    return basename(destination);
  }

  /** Only a manuscript that was already set aside can leave Polaris. */
  deletedPath(id: unknown) {
    return this.pathFor(id, this.deleted);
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
