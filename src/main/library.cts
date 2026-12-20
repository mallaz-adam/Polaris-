import { randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { basename, isAbsolute, join, relative, sep } from 'node:path';
import { backup as copyDatabase, DatabaseSync } from 'node:sqlite';
import type { ArchiveEntry, ArchiveListing, ManuscriptRecord, Note, StoredPreferences } from '../shared/library-types.cjs';

const idPattern = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const keptCopies = 7;
const movedFolder = 'Moved into Polaris.db';
const companions = ['', '-wal', '-shm'];
/** How the page looked and where the writer was. Kept together because only the page itself reads it. */
const lookFields = ['typography', 'atmosphere', 'canvas', 'field', 'selections', 'scrollTop'] as const;

const schema = `
  CREATE TABLE writings (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    search TEXT NOT NULL,   -- Title and text without capitals, accents or vowel marks
    look TEXT NOT NULL,     -- JSON: typeface, page color, scene and the writer's place
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    finished_at INTEGER,
    design TEXT,            -- JSON: what a finished piece is dressed in
    deleted_at INTEGER
  ) STRICT;
  CREATE INDEX writings_by_change ON writings (updated_at DESC);
  CREATE TABLE notes (
    id TEXT PRIMARY KEY,
    writing_id TEXT NOT NULL REFERENCES writings (id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    quote TEXT NOT NULL,    -- The words it was written beside, if any
    search TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  ) STRICT;
  CREATE INDEX notes_by_writing ON notes (writing_id, created_at);
  CREATE TABLE settings (name TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
  PRAGMA user_version = 1;
`;

const backupNote = `Polaris backup

Polaris.db holds everything: every writing, its notes, its design and your settings.
Writings holds the same words as plain Markdown files, readable without Polaris.

To bring writings back, open Polaris and choose Archive > Bring back a backup, then
Polaris.db from this folder. Nothing already in Polaris is replaced.
`;

type Whole = ManuscriptRecord & { deletedAt?: number; notes?: Note[] };
type Row = Record<string, string | number | null>;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function checkId(id: unknown) {
  if (typeof id !== 'string' || !idPattern.test(id)) throw new Error('Unknown manuscript.');
  return id;
}

const time = (stamp: unknown) => typeof stamp === 'number' && Number.isFinite(stamp) ? Math.round(stamp) : undefined;

function parseNote(value: unknown): Note {
  if (!isObject(value) || typeof value.body !== 'string' || time(value.createdAt) === undefined || time(value.updatedAt) === undefined) {
    throw new Error('This is not a note Polaris can read.');
  }
  return {
    id: checkId(value.id), writingId: checkId(value.writingId), body: value.body, quote: typeof value.quote === 'string' ? value.quote : '',
    createdAt: time(value.createdAt)!, updatedAt: time(value.updatedAt)!,
  };
}

function parseManuscript(value: unknown): Whole {
  if (!isObject(value) || (value.version !== 1 && value.version !== 2) || typeof value.id !== 'string' || !idPattern.test(value.id) ||
      typeof value.title !== 'string' || typeof value.body !== 'string' ||
      time(value.createdAt) === undefined || time(value.updatedAt) === undefined) {
    throw new Error('This is not a manuscript Polaris can read.');
  }
  const { version, id, title, body, typography, atmosphere, canvas, field, selections, scrollTop, design } = value;
  return {
    version, id, title, body, createdAt: time(value.createdAt)!, updatedAt: time(value.updatedAt)!,
    typography, atmosphere, canvas, field, selections, scrollTop,
    finishedAt: time(value.finishedAt), design, notes: Array.isArray(value.notes) ? value.notes.map(parseNote) : [],
  };
}

function fromJson(text: unknown): unknown {
  try { return JSON.parse(String(text)); } catch { return undefined; }
}

/** Accents, vowel marks and capitals do not matter when searching. */
function plain(text: string) {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
}

/** A name Windows accepts for a file. */
export function fileName(title: string) {
  const safe = title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80).replace(/[. ]+$/, '');
  return !safe || /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(safe) ? 'Untitled' : safe;
}

/** Markdown joins single line breaks, so each one inside a paragraph becomes a hard break. */
export function toMarkdown(title: string, body: string) {
  const heading = title.replace(/\s+/g, ' ').trim();
  const text = body.replace(/([^\n])\n(?=[^\n])/g, '$1  \n');
  return heading ? `# ${heading}\n\n${text}` : text;
}

function localStamp() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 19).replace('T', ' ').replaceAll(':', '.');
}

class Damaged extends Error {}

/**
 * Every writing, note and setting, in one SQLite database. A save has reached the disk before it is reported,
 * so a crash or a power cut leaves the last saved words whole.
 */
export class Library {
  private readonly file: string;
  private readonly copies: string;
  private readonly folder: string; // Files from before the database, or put there by hand
  private connection?: DatabaseSync;
  private recovered?: string;

  constructor(private readonly root: string) {
    this.file = join(root, 'Polaris.db');
    this.copies = join(root, 'Backups');
    this.folder = join(root, 'Manuscripts');
  }

  /** Opened when first needed, and tried again after a failure. */
  private get db() {
    if (!this.connection) {
      mkdirSync(this.root, { recursive: true });
      this.connection = this.connect();
      try {
        this.takeInFiles();
      } catch (error) {
        this.close(); // Never a half-moved library
        throw error;
      }
    }
    return this.connection;
  }

  close() {
    this.connection?.close();
    this.connection = undefined;
  }

  private ready(path: string) {
    const db = new DatabaseSync(path, { timeout: 4000 });
    try {
      // FULL waits for the disk on every save, so saved words survive a power cut.
      db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON;');
      if (Object.values(db.prepare('PRAGMA quick_check(1)').get() ?? {})[0] !== 'ok') throw new Damaged('The library file is damaged.');
      const version = Number(db.prepare('PRAGMA user_version').get()!.user_version);
      if (version > 1) throw new Error('This library was made by a newer Polaris.');
      if (version === 0) this.together(() => db.exec(schema), db);
      return db;
    } catch (error) {
      db.close();
      throw error;
    }
  }

  private connect() {
    try {
      return this.ready(this.file);
    } catch (error) {
      // 11 and 26 are SQLite's own words for a damaged file. Any other trouble may pass, and must not cost the writer a library.
      if (!(error instanceof Damaged) && !(isObject(error) && [11, 26].includes(Number(error.errcode) & 255))) throw error;
      console.error('The library file is damaged. It is kept, and Polaris returns to its newest good copy.', error);
      const aside = join(this.root, `Polaris damaged ${localStamp()}.db`);
      for (const end of companions) if (existsSync(this.file + end)) renameSync(this.file + end, aside + end);
      for (const name of this.dailyCopies()) {
        try {
          copyFileSync(join(this.copies, name), this.file);
          const db = this.ready(this.file);
          this.recovered = name.slice(8, 18);
          return db;
        } catch {
          for (const end of companions) rmSync(this.file + end, { force: true });
        }
      }
      this.recovered = 'empty';
      return this.ready(this.file);
    }
  }

  /** All of it happens, or none of it. */
  private together<T>(work: () => T, db: DatabaseSync) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      if (db.isTransaction) db.exec('ROLLBACK');
      throw error;
    }
  }

  // Files from before the database

  private loose() {
    const found: { path: string; deleted: boolean }[] = [];
    for (const [folder, deleted] of [[this.folder, false], [join(this.folder, 'Deleted'), true]] as const) {
      if (existsSync(folder)) for (const name of readdirSync(folder)) if (name.endsWith('.json')) found.push({ path: join(folder, name), deleted });
    }
    return found;
  }

  /**
   * Reads every manuscript file into the database, checks each one word for word, and only then sets the file aside, unchanged.
   * This also takes in a file from an old backup or the Recycle Bin, once it is put back in the Manuscripts folder.
   */
  private takeInFiles() {
    const db = this.connection!;
    const files = this.loose();
    if (!files.length) return;
    const taken: typeof files = [];
    this.together(() => {
      for (const file of files) {
        try {
          const whole = parseManuscript(JSON.parse(readFileSync(file.path, 'utf8')));
          const id = this.adopt({ ...whole, deletedAt: file.deleted ? Math.round(statSync(file.path).mtimeMs) : undefined }, db);
          if (db.prepare('SELECT body FROM writings WHERE id = ?').get(id)?.body === whole.body) taken.push(file);
        } catch (error) {
          // Left where it is. It may still be repairable by hand.
          console.error('A manuscript file could not be read.', basename(file.path), error);
        }
      }
    }, db);
    for (const { path, deleted } of taken) {
      const aside = join(this.folder, movedFolder, deleted ? 'Deleted' : '');
      try {
        mkdirSync(aside, { recursive: true });
        const name = existsSync(join(aside, basename(path))) ? `${basename(path, '.json')} ${localStamp()}.json` : basename(path);
        renameSync(path, join(aside, name));
      } catch (error) {
        // It stays, and is recognized as already here next time.
        console.error('A manuscript file could not be set aside.', basename(path), error);
      }
    }
  }

  /** Adds a writing from elsewhere. If other words are already here under its name, it becomes a second piece, so neither is lost. */
  private adopt(whole: Whole, db: DatabaseSync) {
    const here = db.prepare('SELECT title, body FROM writings WHERE id = ?').get(whole.id);
    let { id, title } = whole;
    if (here) {
      if (here.title === title && here.body === whole.body) {
        this.adoptNotes(whole.notes, id, false, db);
        return id;
      }
      title = `${title.trim() || 'Untitled'} (from a backup)`;
      const twin = db.prepare('SELECT id FROM writings WHERE title = ? AND body = ?').get(title, whole.body);
      if (twin) return String(twin.id);
      id = randomUUID();
    }
    this.store({ ...whole, id, title }, db);
    db.prepare('UPDATE writings SET finished_at = ?, design = ?, deleted_at = ? WHERE id = ?')
      .run(whole.finishedAt ?? null, whole.finishedAt === undefined ? null : JSON.stringify(whole.design ?? {}), whole.deletedAt ?? null, id);
    this.adoptNotes(whole.notes, id, id !== whole.id, db);
    return id;
  }

  private adoptNotes(notes: Note[] = [], writingId: string, renew: boolean, db: DatabaseSync) {
    for (const note of notes) {
      if (!renew && db.prepare('SELECT 1 FROM notes WHERE id = ?').get(note.id)) continue;
      this.storeNote({ ...note, id: renew ? randomUUID() : note.id, writingId }, db);
    }
  }

  // Writings

  /** Finishing, deleting and notes are separate acts. A save only ever carries the words and how the page was left. */
  private store(record: ManuscriptRecord, db = this.db) {
    const look = JSON.stringify(Object.fromEntries(lookFields.map((name) => [name, record[name]])));
    db.prepare(`INSERT INTO writings (id, title, body, search, look, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (id) DO UPDATE SET title = excluded.title, body = excluded.body, search = excluded.search, look = excluded.look, updated_at = excluded.updated_at`)
      .run(record.id, record.title, record.body, plain(`${record.title}\n${record.body}`), look, record.createdAt, record.updatedAt);
  }

  save(value: unknown) {
    this.store(parseManuscript(value));
  }

  private record(row: Row): ManuscriptRecord {
    const look = fromJson(row.look);
    return {
      version: 2, id: String(row.id), title: String(row.title), body: String(row.body),
      createdAt: Number(row.created_at), updatedAt: Number(row.updated_at), ...(isObject(look) ? look : {}),
      ...(row.finished_at !== null && { finishedAt: Number(row.finished_at), design: fromJson(row.design) }),
    };
  }

  read(id: unknown) {
    const row = this.db.prepare('SELECT * FROM writings WHERE id = ? AND deleted_at IS NULL').get(checkId(id));
    if (!row) throw new Error('This manuscript is not here.');
    return this.record(row as Row);
  }

  list(query: unknown = ''): ArchiveListing {
    const sought = plain(typeof query === 'string' ? query.trim() : '');
    const rows = this.db.prepare(`
      SELECT id, title, substr(ltrim(body, char(9, 10, 13, 32)), 1, 320) AS excerpt, look, created_at, updated_at, finished_at, design, deleted_at,
        (SELECT count(*) FROM notes WHERE writing_id = writings.id) AS notes
      FROM writings
      WHERE ?1 = '' OR instr(search, ?1) OR EXISTS (SELECT 1 FROM notes WHERE writing_id = writings.id AND instr(notes.search, ?1))
      ORDER BY updated_at DESC`).all(sought) as Row[];
    const listing: ArchiveListing = { entries: [], deleted: [], unreadable: this.loose().length, recovered: this.recovered };
    for (const row of rows) {
      const look = fromJson(row.look);
      const { typography, atmosphere } = isObject(look) ? look : {};
      const entry: ArchiveEntry = {
        id: String(row.id), title: String(row.title).trim().slice(0, 160), excerpt: String(row.excerpt).trim(),
        createdAt: Number(row.created_at), updatedAt: Number(row.updated_at), notes: Number(row.notes),
        finishedAt: row.finished_at === null ? null : Number(row.finished_at), design: fromJson(row.design), typography, atmosphere,
      };
      (row.deleted_at === null ? listing.entries : listing.deleted).push(entry);
    }
    return listing;
  }

  /** Reopens the last manuscript, or the most recent one. */
  open() {
    const preferences = this.readPreferences();
    const row = this.db.prepare('SELECT * FROM writings WHERE deleted_at IS NULL ORDER BY id = ? DESC, updated_at DESC LIMIT 1')
      .get(typeof preferences.lastManuscript === 'string' ? preferences.lastManuscript : '');
    return { manuscript: row ? this.record(row as Row) : null, preferences };
  }

  private change(sql: string, ...values: (string | number | null)[]) {
    if (!this.db.prepare(sql).run(...values).changes) throw new Error('This manuscript is not here.');
  }

  finish(id: unknown, design: unknown, finishedAt: unknown) {
    if (design !== null && (!isObject(design) || time(finishedAt) === undefined)) throw new Error('A finished writing needs a design and a date.');
    this.change('UPDATE writings SET finished_at = ?, design = ? WHERE id = ? AND deleted_at IS NULL',
      design === null ? null : time(finishedAt)!, design === null ? null : JSON.stringify(design), checkId(id));
  }

  /** Sets a manuscript aside, whole. A save still on its way cannot bring it back. */
  discard(id: unknown) {
    this.change('UPDATE writings SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL', Date.now(), checkId(id));
  }

  restore(id: unknown) {
    this.change('UPDATE writings SET deleted_at = NULL WHERE id = ? AND deleted_at IS NOT NULL', checkId(id));
  }

  /**
   * Only a manuscript already set aside can leave Polaris. It leaves as one complete file, for the Recycle Bin.
   * Put back in the Manuscripts folder, that file returns to the Archive with its notes.
   */
  async release(id: unknown, discardFile: (path: string) => Promise<void>) {
    const row = this.db.prepare('SELECT * FROM writings WHERE id = ? AND deleted_at IS NOT NULL').get(checkId(id)) as Row | undefined;
    if (!row) throw new Error('This manuscript is not in Recently deleted.');
    const path = join(this.folder, `${fileName(String(row.title))} (${String(row.id).slice(0, 8)}).json`);
    mkdirSync(this.folder, { recursive: true });
    writeFileSync(path, JSON.stringify({ ...this.record(row), notes: this.notes(id) } satisfies Whole), 'utf8');
    try {
      await discardFile(path);
    } catch (error) {
      rmSync(path, { force: true });
      throw error;
    }
    this.change('DELETE FROM writings WHERE id = ? AND deleted_at IS NOT NULL', checkId(id));
  }

  // Notes

  private storeNote(note: Note, db = this.db) {
    db.prepare(`INSERT INTO notes (id, writing_id, body, quote, search, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (id) DO UPDATE SET body = excluded.body, quote = excluded.quote, search = excluded.search, updated_at = excluded.updated_at`)
      .run(note.id, note.writingId, note.body, note.quote, plain(note.body), note.createdAt, note.updatedAt);
  }

  saveNote(value: unknown) {
    this.storeNote(parseNote(value));
  }

  notes(writingId: unknown): Note[] {
    return (this.db.prepare('SELECT * FROM notes WHERE writing_id = ? ORDER BY created_at, id').all(checkId(writingId)) as Row[]).map(readNote);
  }

  deleteNote(id: unknown) {
    this.db.prepare('DELETE FROM notes WHERE id = ?').run(checkId(id));
  }

  // Settings

  private readPreferences(): StoredPreferences {
    let value = fromJson(this.db.prepare("SELECT value FROM settings WHERE name = 'preferences'").get()?.value);
    // Before the database they had their own file
    if (!isObject(value)) try { value = JSON.parse(readFileSync(join(this.root, 'polaris-preferences.json'), 'utf8')); } catch { /* A new writer */ }
    return isObject(value) ? value : {};
  }

  savePreferences(value: unknown) {
    if (!isObject(value)) throw new Error('Preferences must be an object.');
    this.db.prepare("INSERT INTO settings VALUES ('preferences', ?) ON CONFLICT (name) DO UPDATE SET value = excluded.value").run(JSON.stringify(value));
  }

  // Copies

  private dailyCopies() {
    return existsSync(this.copies) ? readdirSync(this.copies).filter((name) => /^Polaris \d{4}-\d\d-\d\d\.db$/.test(name)).sort().reverse() : [];
  }

  /** One complete file, with nothing beside it. */
  private async copyTo(path: string) {
    await copyDatabase(this.db, path);
    const copy = new DatabaseSync(path);
    try { copy.exec('PRAGMA journal_mode = DELETE'); } finally { copy.close(); }
  }

  /** The first opening of a day keeps a copy of the library. The last seven such days stay. */
  async keepDailyCopy() {
    const name = `Polaris ${localStamp().slice(0, 10)}.db`;
    if (this.dailyCopies().includes(name) || !this.db.prepare('SELECT 1 FROM writings LIMIT 1').get()) return;
    const unfinished = join(this.copies, 'unfinished.tmp');
    mkdirSync(this.copies, { recursive: true });
    rmSync(unfinished, { force: true });
    await this.copyTo(unfinished);
    renameSync(unfinished, join(this.copies, name));
    for (const old of this.dailyCopies().slice(keptCopies)) rmSync(join(this.copies, old), { force: true });
  }

  /** Copies everything into a new dated folder. Returns that folder's name. */
  async backup(target: string) {
    for (const own of [this.folder, this.copies]) {
      const path = relative(own, target);
      if (!isAbsolute(path) && path !== '..' && !path.startsWith(`..${sep}`)) throw new Error('A backup belongs outside the library.');
    }
    const destination = join(target, `Polaris Backup ${localStamp()}`);
    await mkdir(destination); // Never reuses an earlier backup
    try {
      await this.copyTo(join(destination, 'Polaris.db'));
      const pages = join(destination, 'Writings');
      await mkdir(pages);
      const used = new Set<string>();
      for (const row of this.db.prepare('SELECT id, title, body FROM writings WHERE deleted_at IS NULL ORDER BY created_at').all() as Row[]) {
        let name = fileName(String(row.title));
        if (used.has(name.toLowerCase())) name += ` (${String(row.id).slice(0, 8)})`;
        used.add(name.toLowerCase());
        const notes = this.notes(row.id).map(({ quote, body }) => (quote ? `> ${quote.replace(/\n/g, '\n> ')}\n\n` : '') + body);
        const text = toMarkdown(String(row.title), String(row.body)) + (notes.length ? `\n\n## Notes\n\n${notes.join('\n\n')}\n` : '');
        await writeFile(join(pages, `${name}.md`), text, 'utf8');
      }
      await writeFile(join(destination, 'Read me.txt'), backupNote.replace(/\n/g, '\r\n'), 'utf8');
    } catch (error) {
      await rm(destination, { recursive: true, force: true }).catch(() => {});
      throw error;
    }
    return basename(destination);
  }

  /** Adds whatever a backup holds that is not here. Returns how many writings were added. */
  bringBack(path: string) {
    const db = this.db;
    const count = () => Number(db.prepare('SELECT count(*) AS total FROM writings').get()!.total);
    const before = count();
    const source = new DatabaseSync(path, { readOnly: true });
    try {
      const notes = (source.prepare('SELECT * FROM notes ORDER BY created_at').all() as Row[]).map(readNote);
      const rows = source.prepare('SELECT * FROM writings').all() as Row[];
      this.together(() => {
        for (const row of rows) {
          const whole = parseManuscript({ ...this.record(row), notes: notes.filter(({ writingId }) => writingId === row.id) });
          this.adopt({ ...whole, deletedAt: row.deleted_at === null ? undefined : Number(row.deleted_at) }, db);
        }
      }, db);
      return count() - before;
    } finally {
      source.close();
    }
  }
}

function readNote(row: Row): Note {
  return {
    id: String(row.id), writingId: String(row.writing_id), body: String(row.body), quote: String(row.quote),
    createdAt: Number(row.created_at), updatedAt: Number(row.updated_at),
  };
}
