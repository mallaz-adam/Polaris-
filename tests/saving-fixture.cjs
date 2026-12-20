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
  const button = (scope, name) => page(`[...document.querySelectorAll('${scope} button')].find((b) => b.textContent.startsWith('${name}')).click()`);
  const rows = (count, label) => until(() => page(`return document.querySelectorAll('.archive li').length === ${count}`), label);
  const press = async (key, modifiers = 0) => {
    for (const type of ['keyDown', 'keyUp']) await contents.debugger.sendCommand('Input.dispatchKeyEvent', {
      type, key, code: key.length === 1 ? `Key${key.toUpperCase()}` : key, modifiers,
      windowsVirtualKeyCode: { Enter: 13, Escape: 27 }[key] ?? key.toUpperCase().charCodeAt(0), text: type === 'keyDown' && key === 'Enter' ? '\r' : undefined,
    });
  };
  const painting = () => page("return document.querySelector('.painting-options [aria-pressed=true]')?.textContent");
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
      await click('[data-section="typography"]');
      await click('[data-option="spelling"] input');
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
      // The crash kept the place as well as the words.
      const { body: words, selections } = files()[0];
      assert.deepEqual(selections.body, { anchor: words.length, focus: words.length });
      await until(() => page(`return document.activeElement.dataset.manuscriptField === 'body' && getSelection().focusOffset === ${words.length}`), 'the caret back in its place');

      // Ctrl+S answers quietly, and the answer moves nothing.
      const layout = () => page("return JSON.stringify([...document.querySelectorAll('.manuscript-field, .room-toolbar')].map((e) => e.getBoundingClientRect()))");
      const before = await layout();
      await press('s', 2);
      await until(() => page("return document.querySelector('.save-note').textContent === 'Saved'"), 'save note');
      assert.equal(await layout(), before);
      await capture('note');
      await until(() => page("return document.querySelector('.save-note').textContent === ''"), 'save note gone');

      await openPanel('archive');
      await page("[...document.querySelectorAll('.archive button')].find((button) => button.textContent === 'New manuscript').click()");
      await until(async () => await text('body') === '', 'new manuscript');
      assert.equal(await page('return document.activeElement.dataset.manuscriptField'), 'title');
      assert.equal(await page("return document.querySelector('.writing-room').dataset.atmosphere"), 'forest');
      await contents.insertText('A second evening');
      // This manuscript takes its own painting, typeface and atmosphere.
      await openPanel('appearance');
      await click('[data-section="atmosphere"]');
      await click('.atmospheres button:nth-child(1)');
      const paintings = await page("return Boolean(document.querySelector('.painting-options'))");
      if (paintings) await button('.painting-options', 'Eternal Night');
      await click('[data-section="typography"]');
      await click('[data-preset="novelist"]');
      await openPanel('archive');
      await until(() => page("return document.querySelectorAll('.archive li').length === 2"), 'two archive entries');
      await capture('archive');

      // Reopen the first, then delete the second.
      await page("document.querySelector('.archive li:not([data-current]) .archive-open').click()");
      await until(async () => await text('title') === 'La nuit', 'first manuscript reopened');
      const second = files().find(({ id }) => id !== first);
      assert.equal(second.title, 'A second evening');
      const look = ({ atmosphere, typography, canvas }) => [atmosphere, typography.preset, canvas.mode];
      assert.deepEqual(look(second), ['midnight', 'novelist', paintings ? 'living' : 'off']);
      assert.equal(await page("return document.querySelector('.writing-room').dataset.atmosphere"), 'forest');
      assert.equal(await page("return document.querySelector('.writing-room').dataset.typography"), 'manuscript');
      await openPanel('appearance');
      await click('[data-section="atmosphere"]');
      if (paintings) assert.equal(await painting(), 'Plain page');

      // Search reads the text itself. Escape clears it and leaves the panel open.
      await openPanel('archive');
      await rows(2, 'archive before search');
      await page("document.querySelector('[data-archive=search]').focus()");
      await contents.insertText('BEFORE closing');
      await rows(1, 'search result');
      assert.equal(await page("return document.querySelector('.archive-open span').textContent"), 'La nuit');
      await capture('search');
      await press('Escape');
      await rows(2, 'search cleared');
      assert.equal(await page("return document.querySelector('.control-panel').dataset.open"), 'true');

      // The first was created first; the second changed last, until the first is renamed.
      const names = () => page("return [...document.querySelectorAll('.archive-open span')].map((e) => e.textContent)");
      await button('.archive-order', 'Created');
      assert.deepEqual(await names(), ['A second evening', 'La nuit']);
      const rename = async (selector, title) => {
        await page(`document.querySelector('${selector} .archive-rename').focus()`);
        await click(`${selector} .archive-rename`);
        await until(() => page("return document.activeElement.name === 'title'"), 'rename field');
        await capture('rename');
        await contents.insertText(title);
        await press('Enter');
        await until(async () => (await names()).includes(title), `renamed ${title}`);
      };
      const others = files().find(({ id }) => id === second.id);
      await rename('.archive li:not([data-current])', 'A third evening');
      const renamed = files().find(({ id }) => id === second.id);
      assert.deepEqual({ ...renamed, title: '', updatedAt: 0 }, { ...others, title: '', updatedAt: 0 });
      await button('.archive-order', 'Last changed');
      assert.deepEqual(await names(), ['A third evening', 'La nuit']);
      await rename('.archive li[data-current]', 'La nuit claire');
      assert.equal(await text('title'), 'La nuit claire');
      assert.equal(await text('body'), words);
      assert.deepEqual(await names(), ['La nuit claire', 'A third evening']);
      await rename('.archive li[data-current]', 'La nuit');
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
      await rows(1, 'deleted entry');
      assert.deepEqual(trashed, []);
      assert.equal(files().length, 1);
      assert.equal(await page("return document.querySelector('.control-panel').dataset.open"), 'true');

      // Deleting is reversible, and the restored file is the same one.
      await click('.archive-aside');
      await rows(1, 'recently deleted');
      await capture('deleted');
      await click('.archive-restore');
      await rows(0, 'restored');
      assert.deepEqual(files().find(({ id }) => id === second.id), renamed);
      await button('.archive', 'Back to Archive');
      await rows(2, 'archive after restoring');

      // Deleting the open manuscript keeps its very last words.
      await page("document.querySelector('.archive li:not([data-current]) .archive-open').click()");
      await until(async () => await text('title') === 'A third evening', 'second reopened');
      assert.equal(await page("return document.querySelector('.writing-room').dataset.typography"), 'novelist');
      await openPanel('appearance');
      await click('[data-section="atmosphere"]');
      if (paintings) assert.equal(await painting(), 'Eternal Night');
      await openPanel('archive');
      await rows(2, 'archive with second open');
      await focusEnd('body');
      await contents.insertText('Unsaved last words');
      await openPanel('archive');
      await click('.archive li[data-current] .archive-delete');
      await click('.archive-confirm button:last-child');
      await until(async () => await text('title') === '', 'blank page after deleting');
      const aside = join(folder, 'Deleted', `${second.id}.json`);
      assert.equal(JSON.parse(fs.readFileSync(aside, 'utf8')).body, 'Unsaved last words');

      // Only from Recently deleted can it leave for the Recycle Bin.
      await openPanel('archive');
      await rows(1, 'one left');
      await click('.archive-aside');
      await click('.archive-delete');
      await click('.archive-confirm button:last-child');
      await rows(0, 'emptied');
      assert.deepEqual(trashed, [aside]);
      await button('.archive', 'Back to Archive');
      await rows(1, 'first remains');
      await page("document.querySelector('.archive-open').click()");
      await until(async () => await text('title') === 'La nuit', 'first reopened');

      // A backup starts by storing the open words, and says where it went.
      const safe = join(profile, 'Elsewhere');
      fs.mkdirSync(safe);
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [safe] });
      await openPanel('archive');
      await click('[data-archive=backup]');
      await until(() => page("return document.querySelector('.archive').textContent.includes('Copied to “Polaris Backup')"), 'backup notice');
      const [copy] = fs.readdirSync(safe);
      assert.equal(fs.readFileSync(join(safe, copy, 'Manuscripts', `${first}.json`), 'utf8'), fs.readFileSync(join(folder, `${first}.json`), 'utf8'));
      await capture('backup');

      const exported = join(profile, 'export.txt');
      let suggested;
      dialog.showSaveDialog = async (_window, options) => { suggested = options.defaultPath; return { canceled: false, filePath: exported }; };
      await openPanel('save');
      await capture('save');
      await click('[data-export=txt]');
      await until(() => fs.existsSync(exported) && fs.readFileSync(exported, 'utf8').startsWith('La nuit\n\nLast words'), 'export');
      assert.equal(suggested, 'La nuit.txt');
      const marked = join(profile, 'export.md');
      dialog.showSaveDialog = async (_window, options) => { suggested = options.defaultPath; return { canceled: false, filePath: marked }; };
      await click('[data-export=md]');
      await until(() => fs.existsSync(marked) && fs.readFileSync(marked, 'utf8').startsWith('# La nuit\n\nLast words'), 'Markdown export');
      assert.equal(suggested, 'La nuit.md');

      // A disk that refuses writes must be visible, and must hold the window open.
      const renameSync = fs.renameSync;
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
      fs.renameSync = renameSync;
      // The automatic retry recovers without another keystroke.
      await until(() => files()[0].body.includes('After the disk returned.'), 'automatic retry');
      await until(() => page("return !document.querySelector('.save-alert')"), 'notice cleared');
      window.close();
    },
  };
});

require('../dist/main/main.cjs');
