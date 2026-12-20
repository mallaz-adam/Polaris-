import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import electron from 'electron';

const run = promisify(execFile);
// The paintings stay out of public copies until their rights are verified.
const paintings = { skip: !existsSync(new URL('../src/renderer/writing/canvas/assets/tree-midnight.webp', import.meta.url)) && 'needs the private artwork' };

test('the built Electron window supports the writing instrument and review tools', context => desktop(context));
test('Amber Ember follows the native writing surface', context => desktop(context, '--ember-check'));
test('the Literary Room comparison keeps the writing position', context => desktop(context, '--literary-check'));
test('the Living Canvas stays outside the manuscript and quiet while writing', paintings, context => desktop(context, '--canvas-check'));
test('scenes are chosen by picture, answer a touch and stay silent while writing', paintings, context => desktop(context, '--scenes-check'));
test('the Valley of Water moves only its water', paintings, context => desktop(context, '--valley-check'));
test('Silent Winter lets only snow move, and only in the margins', paintings, context => desktop(context, '--winter-check'));
test('Eternal Night keeps its landscape still', paintings, context => desktop(context, '--night-check'));
test('The Forgotten City keeps its stones still between mist, lanterns and water', paintings, context => desktop(context, '--city-check'));
test('a new library starts with the typewriter, Silent Winter and the introduction', paintings, context => desktop(context, '--first-start-check'));
test('the typewriter cursor stays exact, still and readable', context => desktop(context, '--carriage-check'));
test('Typewriter Flow keeps the line near the middle and yields to the writer', context => desktop(context, '--flow-check'));

async function desktop(context, ...args) {
  const profile = await mkdtemp(join(tmpdir(), 'polaris-smoke-'));
  // These checks start from the classic settings. Only the first-start check meets Polaris as a new writer does.
  if (!args.includes('--first-start-check')) await writeFile(join(profile, 'polaris-preferences.json'), JSON.stringify({ welcomed: false }));
  const fixture = fileURLToPath(new URL('./desktop-fixture.cjs', import.meta.url));

  try {
    const { stdout } = await run(electron, [fixture, profile, ...(args.some((flag) => ['--scenes-check', '--first-start-check'].includes(flag)) ? [] : ['--writing-review']), ...args], {
      env: { ...process.env, POLARIS_DEV: '0' },
      timeout: args.includes('--scenes-check') ? 150_000 : 110_000,
    });
    assert.match(stdout, /Polaris desktop smoke check passed/);
    for (const line of stdout.split(/\r?\n/).filter((line) => line.startsWith('Writing '))) {
      context.diagnostic(line);
    }
  } finally {
    await rm(profile, { recursive: true, force: true, maxRetries: 5 });
  }
}
