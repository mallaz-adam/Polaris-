const assert = require('node:assert/strict');
const fs = require('node:fs');
const { join } = require('node:path');
const { app, dialog, shell } = require('electron');

const [profile, phase] = process.argv.slice(2);
const folder = join(profile, 'Manuscripts');
app.setPath('userData', profile);
app.setPath('sessionData', profile);

function fail(error) {
  console.error(error);
  app.exit(1);
}

const files = () => fs.readdirSync(folder).filter((name) => name.endsWith('.json'))
  .map((name) => JSON.parse(fs.readFileSync(join(folder, name), 'utf8')));
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function until(check, message) {
  const deadline = Date.now() + 8000;
  while (!await check()) {
    if (Date.now() > deadline) throw new Error(`Timed out: ${message}`);
    await pause(25);
  }
}

app.once('browser-window-created', (_event, window) => {
  const contents = window.webContents;
  contents.backgroundThrottling = false;
  contents.once('preload-error', (_event, _path, error) => fail(error));
  contents.once('render-process-gone', (_event, details) => fail(details));
  window.once('show', () => { void run().catch(fail); });

  const page = (code) => contents.executeJavaScript(`(() => { ${code} })()`, true);
  const click = (selector) => page(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const text = (name) => page(`return document.querySelector('[data-manuscript-field="${name}"]').textContent`);
  const focusEnd = (name) => page(`
    const field = document.querySelector('[data-manuscript-field="${name}"]');
    field.focus();
    getSelection().selectAllChildren(field);
    getSelection().collapseToEnd();
  `);
  const openPanel = async (tool) => {
    if (await page(`return document.querySelector('[data-tool="${tool}"]').ariaExpanded !== 'true'`)) await click(`[data-tool="${tool}"]`);
    await until(() => page(`return document.querySelector('.control-panel').dataset.anchor === '${tool}'`), `${tool} panel`);
  };
  async function capture(name) {
    if (!process.env.POLARIS_CAPTURE_DIR) return;
    await pause(400);
    fs.writeFileSync(join(process.env.POLARIS_CAPTURE_DIR, `saving-${name}.png`), (await contents.capturePage()).toPNG());
  }

  async function run() {
    contents.debugger.attach('1.3');
    await contents.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true });
    await until(() => page(`document.querySelector('.entrance-skip')?.click(); return !document.querySelector('.entrance-overlay') && Boolean(document.querySelector('.room-prose'))`), 'entrance');
    await phases[phase]();
    console.log(`Saving ${phase} passed`);
  }

  const phases = {
    async close() {
      assert.equal(await text('body'), '');
      // Looking around without writing leaves nothing behind.
      await openPanel('appearance');
      await click('[data-section="atmosphere"]');
      await click('.atmospheres button:nth-child(3)');
      await pause(1100);
      assert.deepEqual(files(), []);
      await click('.room-spelling-toggle input');
      await focusEnd('title');
      await contents.insertText('La nuit');
      await focusEnd('body');
      await contents.insertText('Last words before closing. مساء الخير');
      // No pause: closing itself must write these words.
      window.close();
    },

    async crash() {
      assert.equal(await text('title'), 'La nuit');
      assert.equal(await text('body'), 'Last words before closing. مساء الخير');
      assert.equal(await page("return document.querySelector('.writing-room').dataset.atmosphere"), 'forest');
      assert.equal(await page("return document.querySelector('.room-prose').spellcheck"), true);
      await focusEnd('body');
      await contents.insertText(' ');
      // Never pause long enough for an idle save.
      let typed = '';
      for (let index = 0; index < 48 && !files()[0].body.includes('x'); index++) {
        await contents.insertText('x');
        typed += 'x';
        await pause(100);
      }
      assert.ok(files()[0].body.includes('x'), `Continuous typing was not saved after ${typed.length} edits`);
      console.log(`Saving crash passed`);
      process.kill(process.pid, 'SIGKILL');
      await pause(5000);
    },

    async archive() {
      assert.match(await text('body'), /مساء الخير x+$/);
      const first = files()[0].id;

      await openPanel('archive');
      await page("[...document.querySelectorAll('.archive button')].find((button) => button.textContent === 'New manuscript').click()");
      await until(async () => await text('body') === '', 'new manuscript');
      assert.equal(await page('return document.activeElement.dataset.manuscriptField'), 'title');
      assert.equal(await page("return document.querySelector('.writing-room').dataset.atmosphere"), 'forest');
      await contents.insertText('A second evening');
      await openPanel('archive');
      await until(() => page("return document.querySelectorAll('.archive li').length === 2"), 'two archive entries');
      await capture('archive');

      // Reopen the first, then delete the second.
      await page("document.querySelector('.archive li:not([data-current]) .archive-open').click()");
      await until(async () => await text('title') === 'La nuit', 'first manuscript reopened');
      const second = files().find(({ id }) => id !== first);
      assert.equal(second.title, 'A second evening');
      const trashed = [];
      shell.trashItem = async (path) => { trashed.push(path); fs.rmSync(path); };
      await openPanel('archive');
      await until(() => page("return document.querySelectorAll('.archive li').length === 2"), 'archive relisted');
      await page("document.querySelector('.archive li:not([data-current]) .archive-delete').focus()");
      await click('.archive li:not([data-current]) .archive-delete');
      await until(() => page("return Boolean(document.querySelector('.archive-confirm'))"), 'delete confirmation');
      assert.deepEqual(trashed, []);
      await capture('confirm');
      await click('.archive-confirm button:last-child');
      await until(() => page("return document.querySelectorAll('.archive li').length === 1"), 'deleted entry');
      assert.deepEqual(trashed, [join(folder, `${second.id}.json`)]);
      assert.equal(await page("return document.querySelector('.control-panel').dataset.open"), 'true');

      const exported = join(profile, 'export.txt');
      let suggested;
      dialog.showSaveDialog = async (_window, options) => { suggested = options.defaultPath; return { canceled: false, filePath: exported }; };
      await openPanel('save');
      await capture('save');
      await click('.library-actions button:last-child');
      await until(() => fs.existsSync(exported) && fs.readFileSync(exported, 'utf8').startsWith('La nuit\n\nLast words'), 'export');
      assert.equal(suggested, 'La nuit.txt');

      // A disk that refuses writes must be visible, and must hold the window open.
      const rename = fs.renameSync;
      fs.renameSync = () => { throw Object.assign(new Error('no space'), { code: 'ENOSPC' }); };
      await focusEnd('body');
      await contents.insertText(' After the disk returned.');
      await until(() => page("return Boolean(document.querySelector('.save-alert'))"), 'failure notice');
      await capture('failed');
      let warned = 0;
      dialog.showMessageBoxSync = () => { warned++; return 0; };
      window.close();
      await until(() => warned === 1, 'warning before closing');
      assert.equal(window.isDestroyed(), false);
      fs.renameSync = rename;
      // The automatic retry recovers without another keystroke.
      await until(() => files()[0].body.includes('After the disk returned.'), 'automatic retry');
      await until(() => page("return !document.querySelector('.save-alert')"), 'notice cleared');
      window.close();
    },
  };
});

require('../dist/main/main.cjs');
