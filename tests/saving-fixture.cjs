const assert = require('node:assert/strict');
const fs = require('node:fs');
const { join } = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { app, dialog, shell } = require('electron');

const [profile, phase] = process.argv.slice(2);
app.setPath('userData', profile);
app.setPath('sessionData', profile);

function fail(error) {
  console.error(error);
  app.exit(1);
}

// Read through a second connection, as any other program would see the file.
function rows(sql, path = join(profile, 'Polaris.db')) {
  const db = new DatabaseSync(path, { readOnly: true });
  try { return db.prepare(sql).all(); } finally { db.close(); }
}
const files = (where = 'deleted_at IS NULL', path) => rows(`SELECT * FROM writings WHERE ${where} ORDER BY created_at`, path)
  .map(({ look, search: _, updated_at: updatedAt, ...row }) => ({ ...row, ...JSON.parse(look), updatedAt }));
const notes = (path) => rows('SELECT body, quote FROM notes ORDER BY created_at', path).map((row) => ({ ...row }));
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

  const page = (code) => contents.executeJavaScript(`(() => { ${code} })()`, true)
    .catch((error) => { throw new Error(`${error.message}\n${code}`); });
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
  const cards = (count, label) => until(() => page(`return document.querySelectorAll('.archive li').length === ${count}`), label);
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
      await click('.notes-handle');
      await until(() => page("return document.activeElement.matches('.notes-panel textarea')"), 'a first note');
      await contents.insertText('Last thought before closing. فكرة');
      // No pause: closing itself must write these words and this note.
      window.close();
    },

    async crash() {
      assert.equal(await text('title'), 'La nuit');
      assert.equal(await text('body'), 'Last words before closing. مساء الخير');
      assert.equal(await page("return document.querySelector('.writing-room').dataset.atmosphere"), 'forest');
      assert.equal(await page("return document.querySelector('.room-prose').spellcheck"), true);
      await until(() => page("return document.querySelector('.notes-handle').textContent === '1'"), 'the note kept');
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
      await cards(2, 'archive before search');
      await page("document.querySelector('[data-archive=search]').focus()");
      await contents.insertText('BEFORE closing');
      await cards(1, 'search result');
      assert.equal(await page("return document.querySelector('.archive-open span').textContent"), 'La nuit');
      await capture('search');
      await press('Escape');
      await cards(2, 'search cleared');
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
      shell.trashItem = async (path) => { trashed.push(JSON.parse(fs.readFileSync(path, 'utf8'))); fs.rmSync(path); };
      await openPanel('archive');
      await until(() => page("return document.querySelectorAll('.archive li').length === 2"), 'archive relisted');
      await page("document.querySelector('.archive li:not([data-current]) .archive-delete').focus()");
      await click('.archive li:not([data-current]) .archive-delete');
      await until(() => page("return Boolean(document.querySelector('.archive-confirm'))"), 'delete confirmation');
      assert.deepEqual(trashed, []);
      await capture('confirm');
      await click('.archive-confirm button:last-child');
      await cards(1, 'deleted entry');
      assert.deepEqual(trashed, []);
      assert.equal(files().length, 1);
      assert.equal(await page("return document.querySelector('.control-panel').dataset.open"), 'true');

      // Deleting is reversible, and the restored file is the same one.
      await click('.archive-aside');
      await cards(1, 'recently deleted');
      await capture('deleted');
      await click('.archive-restore');
      await cards(0, 'restored');
      assert.deepEqual(files().find(({ id }) => id === second.id), renamed);
      await button('.archive', 'Back to Archive');
      await cards(2, 'archive after restoring');

      // Deleting the open manuscript keeps its very last words.
      await page("document.querySelector('.archive li:not([data-current]) .archive-open').click()");
      await until(async () => await text('title') === 'A third evening', 'second reopened');
      assert.equal(await page("return document.querySelector('.writing-room').dataset.typography"), 'novelist');
      await openPanel('appearance');
      await click('[data-section="atmosphere"]');
      if (paintings) assert.equal(await painting(), 'Eternal Night');
      await openPanel('archive');
      await cards(2, 'archive with second open');
      await focusEnd('body');
      await contents.insertText('Unsaved last words');
      await openPanel('archive');
      await click('.archive li[data-current] .archive-delete');
      await click('.archive-confirm button:last-child');
      await until(async () => await text('title') === '', 'blank page after deleting');
      assert.equal(files('deleted_at IS NOT NULL')[0].body, 'Unsaved last words');

      // Only from Recently deleted can it leave for the Recycle Bin.
      await openPanel('archive');
      await cards(1, 'one left');
      await click('.archive-aside');
      await click('.archive-delete');
      await click('.archive-confirm button:last-child');
      await cards(0, 'emptied');
      assert.deepEqual(trashed.map(({ id, body }) => [id, body]), [[second.id, 'Unsaved last words']]);
      assert.equal(files('1').length, 1);
      await button('.archive', 'Back to Archive');
      await cards(1, 'first remains');
      await page("document.querySelector('.archive-open').click()");
      await until(async () => await text('title') === 'La nuit', 'first reopened');

      // Words can be noted beside the text. The note is saved by itself, and shows its words again.
      const selectWords = (from, to) => page(`
        const field = document.querySelector('.room-prose');
        field.focus();
        getSelection().setBaseAndExtent(field.firstChild, ${from}, field.firstChild, ${to});
      `);
      const body = await layout();
      await selectWords(5, 10);
      await until(() => page("return document.querySelector('.notes-handle').getAttribute('aria-label') === 'Note these words'"), 'words ready to note');
      await press('m', 10);
      await until(() => page("return document.activeElement.matches('.notes-panel textarea')"), 'a note beside words');
      await contents.insertText('Which ones?');
      await until(() => notes().some((note) => note.body === 'Which ones?' && note.quote === 'words'), 'the note saved by itself');
      assert.equal(await layout(), body, 'Opening the notes moved the page');
      await capture('notes');
      await page("[...document.querySelectorAll('.notes-panel textarea')][1].setSelectionRange(0, 5)");
      await contents.insertText('What');
      await until(() => notes().some((note) => note.body === 'What ones?'), 'the note changed in place');
      await page("getSelection().removeAllRanges(); document.querySelector('.note-quote').click()");
      assert.equal(await page('return getSelection().toString()'), 'words');
      // Deleting can be taken back, and an empty note leaves nothing behind.
      await page("[...document.querySelectorAll('.notes-panel li')][1].querySelector('footer button').click()");
      await until(() => notes().length === 1, 'the note deleted');
      await page("[...document.querySelectorAll('.notes-undo button')].at(-1).click()");
      await until(() => notes().length === 2, 'the note brought back');
      await click('[data-notes=add]');
      await until(() => page("return document.querySelectorAll('.notes-panel li').length === 3"), 'a blank note');
      await press('Escape');
      await until(() => page("return document.querySelectorAll('.notes-panel li').length === 2 && document.activeElement.dataset.manuscriptField === 'body'"), 'back to the page');
      assert.equal(notes().length, 2);
      await openPanel('archive');
      await page("document.querySelector('[data-archive=search]').focus()");
      await contents.insertText('what ONES');
      await cards(1, 'found by its note');
      assert.match(await page("return document.querySelector('.archive-open small').textContent"), /2 notes/);
      await press('Escape');

      // Finishing keeps it as an article in the scene and color it was written in. Both stay when the page changes later.
      await openPanel('save');
      await click('[data-finish=finish]');
      await until(() => page("return document.querySelector('.article-view h1')?.textContent === 'La nuit'"), 'the article');
      const article = () => page("const { dress, swatch } = document.querySelector('.article-view').dataset; return [dress, swatch]");
      assert.deepEqual(await article(), ['plain', 'forest']);
      assert.equal(await page("return document.querySelector('.article-body').textContent"), words);
      assert.equal(await page("return CSS.highlights.get('noted').size"), 1);
      assert.equal(await page("return Boolean(document.querySelector('.room-prose').closest('[inert]'))"), true);
      await capture('article');
      await page("const body = document.querySelector('.article-body p'); getSelection().setBaseAndExtent(body.firstChild, 0, body.firstChild, 4); document.querySelector('.article-view .notes-handle').click()");
      await contents.insertText('Written while reading');
      await until(() => notes().some((note) => note.body === 'Written while reading' && note.quote === 'Last'), 'a note from the article');
      await press('Escape');
      await press('Escape');
      await until(() => page("return !document.querySelector('.article-view') && document.activeElement.dataset.manuscriptField === 'body'"), 'back to writing');
      await openPanel('appearance');
      await click('[data-section="atmosphere"]');
      await click('.atmospheres button:nth-child(2)');
      if (paintings) await button('.painting-options', 'Valley of Water');
      await openPanel('archive');
      await until(() => page("return document.querySelectorAll('.archive li[data-finished]').length === 1"), 'a finished piece in the Archive');
      await button('.archive-shelves', 'Drafts');
      await cards(0, 'no drafts');
      await button('.archive-shelves', 'Finished');
      await cards(1, 'one finished');
      await click('.archive-open');
      await until(() => page("return Boolean(document.querySelector('.article-view'))"), 'the article again');
      assert.deepEqual(await article(), ['plain', 'forest']);
      await click('[data-article=archive]');
      await until(() => page("return !document.querySelector('.article-view') && document.querySelector('.control-panel').dataset.anchor === 'archive' && document.querySelector('.control-panel').dataset.open === 'true'"), 'back to the Archive');
      await openPanel('save');
      await click('[data-finish=again]');
      await until(async () => (await article().catch(() => []))[1] === 'parchment', 'dressed anew');
      assert.deepEqual(await article(), [paintings ? 'valley' : 'plain', 'parchment']);
      if (paintings) await until(() => page("const image = document.querySelector('.article-art img'); return image.complete && image.naturalWidth > 1200"), 'the painting');
      await capture('article-valley');
      await click('[data-article=edit]');
      await openPanel('save');
      await click('[data-finish=undo]');
      await until(() => page("return Boolean(document.querySelector('[data-finish=finish]'))"), 'a draft again');
      assert.equal(files()[0].finished_at, null);
      await click('[data-finish=finish]');
      await until(() => page("return Boolean(document.querySelector('.article-view'))"), 'finished once more');
      await click('[data-article=edit]');
      await until(() => page("return !document.querySelector('.article-view')"), 'ready to write');

      // A backup starts by storing the open words, and says where it went.
      const safe = join(profile, 'Elsewhere');
      fs.mkdirSync(safe);
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [safe] });
      await openPanel('archive');
      await click('[data-archive=backup]');
      await until(() => page("return document.querySelector('.archive').textContent.includes('Copied to “Polaris Backup')"), 'backup notice');
      const [copy] = fs.readdirSync(safe);
      const saved = join(safe, copy, 'Polaris.db');
      assert.deepEqual([files('1', saved), notes(saved)], [files('1'), notes()]);
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [saved] });
      await click('[data-archive=bring-back]');
      await until(() => page("return document.querySelector('.archive').textContent.includes('already here')"), 'nothing to bring back');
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
      const { prepare } = DatabaseSync.prototype;
      DatabaseSync.prototype.prepare = function full(sql) {
        if (/^INSERT INTO writings/.test(sql)) throw Object.assign(new Error('database or disk is full'), { errcode: 13 });
        return prepare.call(this, sql);
      };
      await focusEnd('body');
      await contents.insertText(' After the disk returned.');
      await until(() => page("return Boolean(document.querySelector('.save-alert'))"), 'failure notice');
      await capture('failed');
      let warned = 0;
      dialog.showMessageBoxSync = () => { warned++; return 0; };
      window.close();
      await until(() => warned === 1, 'warning before closing');
      assert.equal(window.isDestroyed(), false);
      DatabaseSync.prototype.prepare = prepare;
      // The automatic retry recovers without another keystroke.
      await until(() => files()[0].body.includes('After the disk returned.'), 'automatic retry');
      await until(() => page("return !document.querySelector('.save-alert')"), 'notice cleared');
      window.close();
    },
  };
});

require('../dist/main/main.cjs');
