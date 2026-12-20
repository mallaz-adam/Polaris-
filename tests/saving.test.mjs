import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import electron from 'electron';

const fixture = fileURLToPath(new URL('./saving-fixture.cjs', import.meta.url));

function launch(profile, phase) {
  return new Promise((resolve, reject) => {
    const child = spawn(electron, [fixture, profile, phase], { env: { ...process.env, POLARIS_DEV: '0' }, timeout: 45_000 });
    let output = '';
    child.stdout.on('data', (data) => { output += data; });
    child.stderr.on('data', (data) => { output += data; });
    child.once('error', reject);
    child.once('close', (code) => resolve({ code, output }));
  });
}

test('writing survives closing, a crash, switching manuscripts and a failed disk', async (context) => {
  const profile = await mkdtemp(join(tmpdir(), 'polaris-saving-'));
  await writeFile(join(profile, 'polaris-preferences.json'), JSON.stringify({ welcomed: false })); // The classic settings
  const stored = () => {
    const db = new DatabaseSync(join(profile, 'Polaris.db'), { readOnly: true });
    try {
      return db.prepare('SELECT * FROM writings WHERE deleted_at IS NULL').all()
        .map((row) => ({ ...row, ...JSON.parse(row.look), notes: db.prepare('SELECT * FROM notes WHERE writing_id = ?').all(row.id) }));
    } finally {
      db.close();
    }
  };
  try {
    for (const phase of ['close', 'crash', 'archive']) {
      await context.test(phase, async () => {
        const { code, output } = await launch(profile, phase);
        assert.match(output, new RegExp(`Saving ${phase} passed`), output);
        if (phase !== 'crash') assert.equal(code, 0, output);
        const files = stored();
        if (phase === 'close') {
          assert.equal(files.length, 1);
          assert.equal(files[0].title, 'La nuit');
          assert.equal(files[0].body, 'Last words before closing. مساء الخير');
          assert.equal(files[0].atmosphere, 'forest');
          assert.deepEqual(files[0].notes.map(({ body }) => body), ['Last thought before closing. فكرة']);
        }
        if (phase === 'archive') {
          assert.equal(files.length, 1);
          assert.match(files[0].body, /After the disk returned\./);
          assert.ok(files[0].finished_at);
        }
      });
    }
  } finally {
    await rm(profile, { recursive: true, force: true, maxRetries: 5 });
  }
});
