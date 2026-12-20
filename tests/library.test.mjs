import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { Library } from '../dist/main/library.cjs';

const first = '11111111-1111-4111-8111-111111111111';
const second = '22222222-2222-4222-8222-222222222222';
const third = '33333333-3333-4333-8333-333333333333';
const record = (id, body, updatedAt = 1) => ({ version: 2, id, title: 'T', body, createdAt: 1, updatedAt });
const old = (id, body, more) => ({ ...record(id, body), version: 1, ...more });
const note = (id, writingId, body, quote = '') => ({ id, writingId, body, quote, createdAt: 3, updatedAt: 4 });
const design = { scene: 'valley', atmosphere: 'forest', typography: { preset: 'novelist', textSize: 100 } };
const same = (value) => JSON.parse(JSON.stringify(value));

async function withLibrary(check) {
  const root = await mkdtemp(join(tmpdir(), 'polaris-library-'));
  const opened = [];
  const open = (folder = root) => { const library = new Library(folder); opened.push(library); return library; };
  try {
    await check(open(), root, open);
  } finally {
    for (const library of opened) library.close();
    await rm(root, { recursive: true, force: true, maxRetries: 5 });
  }
}

async function quietly(action) {
  const { error } = console;
  console.error = () => {};
  try { return await action(); } finally { console.error = error; }
}

test('keeps exact multilingual text and reopens the last manuscript', () => withLibrary((library, _root, open) => {
  const body = 'Élan \u{1f319}\n\nمساء الخير\n\n';
  library.save(record(first, body, 5));
  library.save(record(second, 'newer', 9));
  library.savePreferences({ lastManuscript: first });
  library.close();
  const reopened = open();
  assert.equal(reopened.open().manuscript.body, body);
  assert.deepEqual(reopened.list().entries.map((entry) => entry.id), [second, first]);
}));

test('files from before the database move in word for word and stay as they were', () => withLibrary(async (library, root, open) => {
  const folder = join(root, 'Manuscripts');
  await mkdir(join(folder, 'Deleted'), { recursive: true });
  const kept = old(first, 'Première nuit\n\nمَسَاء الخير \u{1f319}\n', {
    updatedAt: 1234.6, canvas: { scene: 'night', mode: 'still' }, atmosphere: 'sepia', typography: { preset: 'letter', textSize: 110 },
    field: 'body', selections: { body: { anchor: 4, focus: 9 } }, scrollTop: 40,
  });
  const files = { [`${first}.json`]: JSON.stringify(kept), [join('Deleted', `${second}.json`)]: JSON.stringify(old(second, 'set aside')), [`${third}.json`]: '{"version":1,"id":' };
  for (const [name, text] of Object.entries(files)) await writeFile(join(folder, name), text);
  await writeFile(join(root, 'polaris-preferences.json'), JSON.stringify({ lastManuscript: first, flow: true }));

  const { manuscript, preferences } = await quietly(() => library.open());
  assert.deepEqual(same(manuscript), { ...kept, version: 2, updatedAt: 1235 });
  assert.equal(preferences.flow, true);
  const { entries, deleted, unreadable } = library.list();
  assert.deepEqual([entries.map(({ id }) => id), deleted.map(({ id }) => id), unreadable], [[first], [second], 1]);
  // The originals are only set aside. A damaged one is not touched at all.
  const aside = join(folder, 'Moved into Polaris.db');
  assert.equal(await readFile(join(aside, `${first}.json`), 'utf8'), files[`${first}.json`]);
  assert.equal(await readFile(join(aside, 'Deleted', `${second}.json`), 'utf8'), files[join('Deleted', `${second}.json`)]);
  assert.equal(await readFile(join(folder, `${third}.json`), 'utf8'), files[`${third}.json`]);

  // Later changes are not undone by opening again, or by an old file put back. Both versions stay.
  library.save({ ...record(first, 'rewritten', 2000) });
  library.close();
  await cp(join(aside, `${first}.json`), join(folder, `${first}.json`));
  const again = open();
  const bodies = (await quietly(() => again.list())).entries.map(({ title, excerpt }) => [title, excerpt.slice(0, 13)]);
  assert.deepEqual(bodies, [['T', 'rewritten'], ['T (from a backup)', 'Première nuit']]);
  again.close();
  await cp(join(aside, `${first}.json`), join(folder, `${first}.json`));
  assert.equal((await quietly(() => open().list())).entries.length, 2);
}));

test('a process that dies in the middle of writing leaves the last saved words whole', () => withLibrary(async (library, root, open) => {
  library.close();
  const code = `import { Library } from ${JSON.stringify(pathToFileURL(join(import.meta.dirname, '../dist/main/library.cjs')).href)};
    const library = new Library(${JSON.stringify(root)});
    for (let index = 0; ; index++) {
      library.save({ version: 2, id: '${first}', title: 'T', body: 'word '.repeat(4000) + index, createdAt: 1, updatedAt: index });
      process.stdout.write(index + '\\n');
    }`;
  const child = spawn(process.execPath, ['--input-type=module', '-e', code]);
  let output = '';
  await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.stdout.on('data', (data) => { output += data; if (output.split('\n').length > 40) child.kill('SIGKILL'); });
    child.once('close', resolve);
  });
  const reported = Number(output.slice(0, output.lastIndexOf('\n')).split('\n').at(-1));
  const { body, updatedAt } = open().read(first);
  assert.ok(updatedAt >= reported, `${updatedAt} is older than the reported ${reported}`);
  assert.equal(body, 'word '.repeat(4000) + updatedAt);
}));

test('a deleted manuscript is set aside whole and can be restored', () => withLibrary(async (library) => {
  const whole = { ...record(first, 'kept words'), canvas: { scene: 'night', mode: 'still' }, scrollTop: 40 };
  library.save(whole);
  library.saveNote(note(third, first, 'a thought'));
  library.discard(first);
  const { entries, deleted } = library.list();
  assert.deepEqual([entries.length, deleted.map(({ id }) => id)], [0, [first]]);
  assert.equal(library.open().manuscript, null);
  // A save that was still on its way keeps its words, and does not bring the manuscript back.
  library.save({ ...whole, body: 'kept words, and the last ones' });
  assert.equal(library.list().entries.length, 0);
  assert.throws(() => library.discard(first));
  library.restore(first);
  assert.deepEqual(same(library.read(first)), { ...whole, body: 'kept words, and the last ones' });
  assert.equal(library.notes(first).length, 1);
  assert.throws(() => library.restore(first));
}));

test('finishing keeps a design that later saves do not change', () => withLibrary((library, _root, open) => {
  library.save(record(first, 'done'));
  assert.equal('finishedAt' in library.read(first), false);
  library.finish(first, design, 50);
  library.save({ ...record(first, 'done, then corrected', 60), atmosphere: 'midnight' });
  library.close();
  const reopened = open();
  const { body, finishedAt, design: kept } = reopened.read(first);
  assert.deepEqual([body, finishedAt, kept], ['done, then corrected', 50, design]);
  assert.deepEqual(reopened.list().entries[0].design, design);
  reopened.finish(first, null, 0);
  assert.equal(reopened.list().entries[0].finishedAt, null);
  assert.throws(() => reopened.finish(second, design, 1));
  assert.throws(() => reopened.finish(first, 'night', 1));
}));

test('notes are kept beside their writing, changed in place and found by search', () => withLibrary((library) => {
  library.save(record(first, 'words'));
  library.save(record(second, 'other'));
  library.saveNote(note(third, first, 'ask about the Éclair', 'wor'));
  library.saveNote({ ...note(third, first, 'ask about the Éclair again', 'wor'), updatedAt: 9 });
  assert.deepEqual(library.notes(first), [{ ...note(third, first, 'ask about the Éclair again', 'wor'), updatedAt: 9 }]);
  assert.deepEqual(library.notes(second), []);
  assert.deepEqual(library.list('eclair').entries.map(({ id, notes }) => [id, notes]), [[first, 1]]);
  library.deleteNote(third);
  assert.equal(library.list('eclair').entries.length, 0);
  assert.throws(() => library.saveNote(note(third, '44444444-4444-4444-8444-444444444444', 'beside nothing')));
}));

test('search reads whole texts and ignores capitals, accents and vowel marks', () => withLibrary((library) => {
  library.save({ ...record(first, `${'x '.repeat(400)}L’Été dernier, 100%_`), createdAt: 7 });
  library.save(record(second, 'مَسَاء الخير'));
  const find = (query) => library.list(query).entries.map(({ id }) => id);
  assert.deepEqual(find(' ete DERNIER '), [first]);
  assert.deepEqual(find('مساء'), [second]);
  assert.deepEqual(find('0%_'), [first]);
  assert.deepEqual(find("' OR 1=1 --"), []);
  assert.equal(find('').length, 2);
  assert.equal(library.list('dernier').entries[0].createdAt, 7);
}));

test('a backup holds everything, is readable without Polaris and can be brought back', () => withLibrary(async (library, root, open) => {
  library.save({ ...record(first, 'one\ntwo'), title: 'A: night?' });
  library.save(record(second, 'set aside'));
  library.saveNote(note(third, first, 'a thought', 'one'));
  library.finish(first, design, 50);
  library.discard(second);
  library.savePreferences({ flow: true });
  for (const own of ['Manuscripts', join('Manuscripts', 'Deleted'), 'Backups']) await assert.rejects(library.backup(join(root, own)), /outside/);
  const name = await library.backup(root);
  assert.match(name, /^Polaris Backup \d{4}-\d\d-\d\d \d\d\.\d\d\.\d\d$/);
  const copy = join(root, name);
  assert.deepEqual((await readdir(copy)).sort(), ['Polaris.db', 'Read me.txt', 'Writings']);
  assert.deepEqual(await readdir(join(copy, 'Writings')), ['A night.md']);
  assert.equal(await readFile(join(copy, 'Writings', 'A night.md'), 'utf8'), '# A: night?\n\none  \ntwo\n\n## Notes\n\n> one\n\na thought\n');

  // On a new computer it is the whole library.
  const elsewhere = open(join(root, 'elsewhere'));
  assert.equal(elsewhere.bringBack(join(copy, 'Polaris.db')), 2);
  assert.deepEqual([same(elsewhere.read(first)), elsewhere.notes(first), elsewhere.list().deleted.length], [same(library.read(first)), library.notes(first), 1]);
  // Here it replaces nothing: what changed since becomes a second piece, once.
  library.save({ ...record(first, 'changed since'), title: 'A: night?' });
  assert.equal(library.bringBack(join(copy, 'Polaris.db')), 1);
  assert.equal(library.bringBack(join(copy, 'Polaris.db')), 0);
  assert.equal(library.read(first).body, 'changed since');
  const twin = library.list().entries.find(({ id }) => id !== first);
  assert.deepEqual([twin.title, twin.notes, twin.design], ['A: night? (from a backup)', 1, design]);
  await writeFile(join(root, 'other.db'), 'not a database, but long enough to look at');
  assert.throws(() => library.bringBack(join(root, 'other.db')));
  assert.equal(library.list().entries.length, 2);
}));

test('a damaged library is kept, and Polaris returns to its newest good copy', () => withLibrary(async (library, root, open) => {
  library.save(record(first, 'safe since this morning'));
  await library.keepDailyCopy();
  const [daily] = await readdir(join(root, 'Backups'));
  assert.match(daily, /^Polaris \d{4}-\d\d-\d\d\.db$/);
  library.save(record(first, 'later'));
  await library.keepDailyCopy(); // Once a day
  library.close();
  for (let day = 1; day <= 9; day++) await cp(join(root, 'Backups', daily), join(root, 'Backups', `Polaris 2020-01-0${day}.db`));
  await writeFile(join(root, 'Polaris.db'), 'x'.repeat(9000));
  const reopened = open();
  const listing = await quietly(() => reopened.list());
  assert.deepEqual([listing.recovered, reopened.read(first).body], [daily.slice(8, 18), 'safe since this morning']);
  const damaged = (await readdir(root)).find((name) => name.startsWith('Polaris damaged'));
  assert.equal(await readFile(join(root, damaged), 'utf8'), 'x'.repeat(9000));
  // Only the newest seven days stay.
  await rm(join(root, 'Backups', daily));
  await reopened.keepDailyCopy();
  assert.deepEqual((await readdir(join(root, 'Backups'))).sort(), [4, 5, 6, 7, 8, 9].map((day) => `Polaris 2020-01-0${day}.db`).concat(daily));
}));

test('a library that is only busy or newer is never mistaken for a damaged one', () => withLibrary(async (library, root, open) => {
  library.save(record(first, 'safe'));
  library.close();
  const other = new DatabaseSync(join(root, 'Polaris.db'));
  other.exec('PRAGMA user_version = 9');
  other.close();
  assert.throws(() => open().list(), /newer/);
  assert.deepEqual((await readdir(root)).filter((name) => name.includes('damaged')), []);
}));

test('only a deleted manuscript can leave, as one file that can come back', () => withLibrary(async (library, root, open) => {
  library.save({ ...record(first, 'gone, then back'), title: 'Night' });
  library.saveNote(note(third, first, 'a thought'));
  library.finish(first, design, 50);
  const bin = join(root, 'bin.json');
  const toBin = (path) => rename(path, bin);
  await assert.rejects(library.release(first, toBin));
  library.discard(first);
  await assert.rejects(library.release(first, async () => { throw new Error('The bin refused.'); }));
  assert.equal(library.list().deleted.length, 1);
  await library.release(first, toBin);
  assert.deepEqual([library.list().deleted.length, library.notes(first).length], [0, 0]);
  library.close();
  await rename(bin, join(root, 'Manuscripts', 'Night.json'));
  const reopened = open();
  assert.deepEqual([reopened.read(first).body, reopened.read(first).design, reopened.notes(first).length], ['gone, then back', design, 1]);
}));

test('rejects identifiers and records that do not belong to the library', () => withLibrary((library, root) => {
  for (const action of ['read', 'discard', 'restore', 'notes', 'deleteNote']) assert.throws(() => library[action]('../polaris-preferences'));
  assert.throws(() => library.save({ ...record(first, 'x'), id: '..\\..\\escape' }));
  assert.throws(() => library.save({ ...record(first, 'x'), version: 3 }));
  assert.throws(() => library.savePreferences([]));
  assert.equal(existsSync(join(root, '..', 'escape.json')), false);
}));
