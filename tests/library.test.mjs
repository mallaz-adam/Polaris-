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
  await rm(library.release(first));
  await pending;
  assert.deepEqual(await readdir(folder), []);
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
  assert.throws(() => library.release('C:/Windows/win.ini'));
}));
