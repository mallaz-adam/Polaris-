import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Library } from '../dist/main/library.cjs';

const first = '11111111-1111-4111-8111-111111111111';
const second = '22222222-2222-4222-8222-222222222222';
const record = (id, body, updatedAt = 1) => ({ version: 1, id, title: 'T', body, createdAt: 1, updatedAt });

async function withLibrary(check) {
  const root = await mkdtemp(join(tmpdir(), 'polaris-library-'));
  try {
    await check(new Library(root), root, join(root, 'Manuscripts'));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

test('keeps exact multilingual text and reopens the last manuscript', () => withLibrary(async (library, root) => {
  const body = 'Élan \u{1f319}\n\nمساء الخير\n\n';
  await library.save(record(first, body, 5));
  await library.save(record(second, 'newer', 9));
  await library.savePreferences({ lastManuscript: first });
  const reopened = await new Library(root).open();
  assert.equal(reopened.manuscript.body, body);
  assert.deepEqual((await library.list()).entries.map((entry) => entry.id), [second, first]);
}));

test('the newest of overlapping saves wins and no temporary files remain', () => withLibrary(async (library, _root, folder) => {
  const saves = Array.from({ length: 25 }, (_, index) => library.save(record(first, `draft ${index}`)));
  library.saveNow(record(first, 'closing words'));
  await Promise.all(saves);
  assert.equal((await library.read(first)).body, 'closing words');
  assert.deepEqual(await readdir(folder), [`${first}.json`]);
}));

test('a save in flight cannot bring back a deleted manuscript', () => withLibrary(async (library, _root, folder) => {
  await library.save(record(first, 'old'));
  const pending = library.save(record(first, 'late'));
  await library.discard(first);
  await pending;
  assert.deepEqual(await readdir(folder), ['Deleted']);
}));

test('a deleted manuscript is set aside whole and can be restored', () => withLibrary(async (library, root) => {
  const whole = { ...record(first, 'kept words'), canvas: { scene: 'night', mode: 'still' }, scrollTop: 40 };
  await library.save(whole);
  await library.discard(first);
  const { entries, deleted } = await new Library(root).list();
  assert.deepEqual([entries.length, deleted.map(({ id }) => id)], [0, [first]]);
  assert.equal((await library.open()).manuscript, null);
  await library.restore(first);
  assert.deepEqual(JSON.parse(JSON.stringify(await library.read(first))), whole);
  // Neither copy may replace the other.
  await library.discard(first);
  await library.save(record(first, 'newer'));
  await assert.rejects(library.restore(first));
  await assert.rejects(library.discard(first));
  assert.equal((await library.read(first)).body, 'newer');
  assert.equal((await library.list()).deleted.length, 1);
}));

test('a backup holds every writing and never reuses a folder or the library itself', () => withLibrary(async (library, root, folder) => {
  await library.save(record(first, 'kept'));
  await library.save(record(second, 'set aside'));
  await library.discard(second);
  await library.savePreferences({ flow: true });
  await assert.rejects(library.backup(folder));
  await assert.rejects(library.backup(join(folder, 'Deleted')));
  const name = await library.backup(root);
  const copy = join(root, name);
  assert.match(name, /^Polaris Backup \d{4}-\d\d-\d\d \d\d\.\d\d\.\d\d$/);
  for (const file of [`${first}.json`, join('Deleted', `${second}.json`)]) {
    assert.equal(await readFile(join(copy, 'Manuscripts', file), 'utf8'), await readFile(join(folder, file), 'utf8'));
  }
  assert.ok((await readFile(join(copy, 'Read me.txt'), 'utf8')).includes(folder));
  // Copied back as the note describes, it is a working library.
  const restored = await new Library(copy).open();
  assert.deepEqual([restored.manuscript.body, restored.preferences.flow], ['kept', true]);
}));

test('search reads whole texts and ignores capitals, accents and vowel marks', () => withLibrary(async (library) => {
  await library.save({ ...record(first, `${'x '.repeat(400)}L’Été dernier`), createdAt: 7 });
  await library.save(record(second, 'مَسَاء الخير'));
  const find = async (query) => (await library.list(query)).entries.map(({ id }) => id);
  assert.deepEqual(await find(' ete DERNIER '), [first]);
  assert.deepEqual(await find('مساء'), [second]);
  assert.deepEqual(await find('absent'), []);
  assert.equal((await find('')).length, 2);
  assert.equal((await library.list('dernier')).entries[0].createdAt, 7);
}));

test('damaged files are kept, reported and skipped', () => withLibrary(async (library, root, folder) => {
  await library.save(record(first, 'safe'));
  await writeFile(join(folder, `${second}.json`), '{"version":1,"id":');
  await writeFile(join(root, 'polaris-preferences.json'), 'not json');
  await writeFile(join(folder, `${first}.json.7.tmp`), 'half a sa');
  const reopened = await new Library(root).open();
  assert.equal(reopened.manuscript.body, 'safe');
  assert.deepEqual(reopened.preferences, {});
  assert.equal((await library.list()).unreadable, 1);
  assert.equal(await readFile(join(folder, `${second}.json`), 'utf8'), '{"version":1,"id":');
  assert.equal((await readdir(folder)).length, 2);
}));

test('rejects identifiers and records that do not belong to the library', () => withLibrary(async (library) => {
  await assert.rejects(library.read('../polaris-preferences'));
  await assert.rejects(library.save({ ...record(first, 'x'), id: '..\\..\\escape' }));
  await assert.rejects(library.save({ ...record(first, 'x'), version: 2 }));
  assert.throws(() => library.deletedPath('C:/Windows/win.ini'));
  for (const action of ['discard', 'restore']) await assert.rejects(library[action]('..\\..\\escape'));
}));
