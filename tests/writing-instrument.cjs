const assert = require('node:assert/strict');
const { clipboard, ClipboardItem } = require('electron');

const multilingual = [
  'Le soir, j’ai relu la lettre. La lumière touchait encore le bord de la fenêtre.',
  'عند المساء فتحت النافذة. في الساعة 9:30 كتبت كلمة Polaris في دفتري.',
  'I left the window open long enough to hear the rain.',
].join('\n\n');

function runInRoom(contents, steps) {
  return contents.executeJavaScript(`(async () => {
    const title = document.querySelector('.room-title');
    const body = document.querySelector('.room-prose');
    const frame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const spans = (editor) => {
      const parts = [];
      let string = '';
      let previousBlock = false;
      for (const child of editor.childNodes) {
        const block = child.nodeName === 'DIV';
        if (child.previousSibling && (previousBlock || block && string && !string.endsWith('\\n'))) string += '\\n';
        const node = block && child.firstChild instanceof Text ? child.firstChild : child;
        let value = child.textContent;
        if (child === editor.lastChild && child.nodeValue === '\\n' && child.previousSibling?.textContent?.endsWith('\\n')) value = '';
        parts.push({ node, start: string.length, length: value.length });
        string += value;
        previousBlock = block;
      }
      return { parts, string };
    };
    const text = (editor) => spans(editor).string;
    const move = (editor, offset) => {
      const { parts } = spans(editor);
      const next = parts.find((part) => offset >= part.start && (offset < part.start + part.length || part.start === offset));
      const part = next ?? parts.filter((part) => part.start + part.length <= offset).at(-1);
      getSelection().collapse(part?.node ?? editor, part ? Math.min(part.length, offset - part.start) : 0);
    };
    const offset = (editor) => {
      const selection = getSelection();
      const part = spans(editor).parts.find((part) => part.node === selection.focusNode);
      if (part) return part.start + Math.min(part.length, selection.focusOffset);
      const range = new Range();
      range.selectNodeContents(editor);
      range.setEnd(selection.focusNode, selection.focusOffset);
      return range.toString().length;
    };
    ${steps}
  })()`);
}

const keyCodes = { Enter: 13, Backspace: 8, Delete: 46, Home: 36, End: 35, ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39 };

async function key(contents, name, modifiers = 0, character) {
  const letter = name.length === 1;
  const windowsVirtualKeyCode = letter ? name.toUpperCase().charCodeAt(0) : keyCodes[name];
  const options = {
    key: name, code: letter ? `Key${name.toUpperCase()}` : name, modifiers, windowsVirtualKeyCode,
  };
  await contents.debugger.sendCommand('Input.dispatchKeyEvent', {
    ...options, type: 'keyDown', text: character ?? (name === 'Enter' ? '\r' : undefined),
  });
  await contents.debugger.sendCommand('Input.dispatchKeyEvent', { ...options, type: 'keyUp' });
}

async function replace(contents, field, value) {
  await runInRoom(contents, `${field}.focus();`);
  await key(contents, 'a', 2);
  if (value) await contents.insertText(value);
  else await key(contents, 'Backspace');
}

function bodyText(contents) {
  return runInRoom(contents, 'return text(body);');
}

async function verifyNativeClipboard(contents, finale) {
  if (process.env.POLARIS_NATIVE_CLIPBOARD !== '1') return;
  const original = await clipboard.read();
  const snapshot = await Promise.all(original.map(async (item) => new ClipboardItem(Object.fromEntries(
    await Promise.all(item.types.map(async (type) => [type, await item.getType(type)])),
  ))));
  const sample = 'Écouter\n\nسطر عربي\nA third line.';

  try {
    await replace(contents, 'body', '');
    await clipboard.write([new ClipboardItem({
      'text/plain': sample,
      'text/html': '<b>Écouter</b><div style="color:red">سطر عربي</div><p>A third line.</p>',
    })]);
    await key(contents, 'v', 2);
    assert.equal(await bodyText(contents), sample);
    assert.equal(await runInRoom(contents, `await frame();await frame();
      return body.hasAttribute('data-ember') && offset(body) === text(body).length;`), true);
    assert.equal(await runInRoom(contents, 'return Boolean(body.querySelector("b, strong, [style]"));'), false);
    await key(contents, 'a', 2);
    await key(contents, 'c', 2);
    assert.equal((await clipboard.readText()).replace(/\r\n/g, '\n'), sample);
    await key(contents, 'x', 2);
    assert.equal(await bodyText(contents), '');
    await key(contents, 'v', 2);
    assert.equal(await bodyText(contents), sample);
    if (finale) {
      await clipboard.writeText(finale);
      await key(contents, 'v', 2);
      assert.equal(await bodyText(contents), sample + finale);
    }
    console.log('Writing clipboard check passed: native copy, cut and multiline plain-text paste.');
  } finally {
    if (snapshot.length) await clipboard.write(snapshot);
    else clipboard.clear();
  }
}

async function checkMouseSelection(contents) {
  await replace(contents, 'body', 'A river passes the orchard.');
  const point = await runInRoom(contents, `
    await frame();
    const range = new Range();
    range.setStart(body.firstChild, 2);
    range.setEnd(body.firstChild, 7);
    const rect = range.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  `);
  for (const event of [
    { type: 'mouseMoved' },
    { type: 'mousePressed', button: 'left', buttons: 1, clickCount: 2 },
    { type: 'mouseReleased', button: 'left', clickCount: 2 },
  ]) await contents.debugger.sendCommand('Input.dispatchMouseEvent', { ...event, ...point });
  assert.equal(await runInRoom(contents, 'await frame(); return getSelection().toString().trimEnd();'), 'river');
}

async function checkLongDocument(contents) {
  const large = (`The rain gathered at the edge of the roof and fell, drop by drop, into the rosemary.\n\n`).repeat(1100);
  await replace(contents, 'body', large);
  await runInRoom(contents, `
    move(body, ${large.length});
    await frame();
    window.instrumentPaintSamples = [];
    window.instrumentTiming = new AbortController();
    body.addEventListener('input', () => {
      const started = performance.now();
      requestAnimationFrame(() => window.instrumentPaintSamples.push(performance.now() - started));
    }, { signal: window.instrumentTiming.signal });
  `);

  for (const letter of 'polariswritingabcdef') await key(contents, letter, 0, letter);
  for (let index = 0; index < 20; index++) await key(contents, 'Backspace');

  const report = await runInRoom(contents, `
    await frame();
    const samples = window.instrumentPaintSamples.sort((a, b) => a - b);
    window.instrumentTiming.abort();
    delete window.instrumentTiming;
    delete window.instrumentPaintSamples;
    return {
      text: text(body),
      count: samples.length,
      median: Math.round(samples[Math.floor(samples.length / 2)]),
      p95: Math.round(samples[Math.floor(samples.length * .95)]),
    };
  `);
  assert.equal(report.text, large);
  assert.equal(report.count, 40);
  console.log(`Writing latency sample: ${large.length} UTF-16 units, ${report.count} edits, median ${report.median} ms and p95 ${report.p95} ms from input event to requestAnimationFrame.`);
  return report;
}

async function checkDiagnostic(contents, window, capture) {
  await runInRoom(contents, `
    document.querySelector('.room-review-trigger').focus();
    document.querySelector('.room-review-trigger').click();
    await frame();
    document.querySelectorAll('[aria-label="Sample manuscript"] button')[2].click();
    await frame();
    [...document.querySelectorAll('.writing-review-tools button')].find((button) => button.textContent === 'Caret diagnostic').click();
    await frame();
  `);
  const empty = await runInRoom(contents, `
    body.focus();
    await frame();
    const data = document.querySelector('.caret-readout').dataset;
    return [data.focused, data.focus, data.source];
  `);
  assert.deepEqual(empty, ['true', '0', 'empty-field']);
  await replace(contents, 'body', multilingual + '\n\n');
  const firstArabic = multilingual.indexOf('ع');
  const diagnostic = (offset) => runInRoom(contents, `
    move(body, ${offset});
    const deadline = performance.now() + 1500;
    do { await frame(); } while (+document.querySelector('.caret-readout').dataset.focus !== ${offset} && performance.now() < deadline);
    const { x, y, lineTop, scrollY, source, anchor, focus } = document.querySelector('.caret-readout').dataset;
    const rect = body.getBoundingClientRect();
    return { x:+x, y:+y, lineTop:+lineTop, scrollY:+scrollY, source, anchor:+anchor, focus:+focus, left:rect.left, right:rect.right };
  `);
  const latin = await diagnostic(0);
  const arabic = await diagnostic(firstArabic);
  const blank = await diagnostic(multilingual.length + 1);
  const trailing = await diagnostic(multilingual.length + 2);
  assert.ok(latin.x - latin.left < 3);
  assert.ok(arabic.right - arabic.x < 3, JSON.stringify({
    latin, arabic, blank, trailing,
    native: await runInRoom(contents, 'return [body.innerHTML, getComputedStyle(body).unicodeBidi, getComputedStyle(body).direction];'),
  }));
  assert.ok(arabic.y > latin.y);
  assert.ok(trailing.y > blank.y && blank.source && trailing.source);
  assert.equal(trailing.focus, multilingual.length + 2);

  await diagnostic(firstArabic + 14);
  await capture(contents, 'instrument-diagnostic');

  const wide = await diagnostic(multilingual.length - 3);
  const size = window.getContentSize();
  window.setContentSize(480, 720);
  const narrow = await diagnostic(multilingual.length - 3);
  assert.ok(narrow.right <= 480 && narrow.y > wide.y);
  const scrolled = await runInRoom(contents, `
    const stage = document.querySelector('.writing-review-stage');
    stage.scrollTop += 100;
    await frame();
    const data = document.querySelector('.caret-readout').dataset;
    return [+data.y, +data.scrollY, stage.scrollTop];
  `);
  assert.ok(scrolled[2] > 0 && scrolled[0] < narrow.y && Math.abs(scrolled[1] - narrow.scrollY) < 1);
  const wrappedBoundary = await diagnostic(multilingual.length);
  assert.ok(Number.isFinite(wrappedBoundary.x) && Number.isFinite(wrappedBoundary.lineTop));
  assert.equal(wrappedBoundary.focus, multilingual.length);
  window.setContentSize(...size);

  await runInRoom(contents, `move(body, 3); await frame();`);
  await contents.debugger.sendCommand('Input.imeSetComposition', { text: 'é', selectionStart: 1, selectionEnd: 1 });
  await runInRoom(contents, 'await frame();');
  const composing = await runInRoom(contents, 'return document.querySelector(".caret-readout").dataset.composing;');
  assert.equal(composing, 'true');
  await contents.debugger.sendCommand('Input.insertText', { text: 'é' });
  const committed = await runInRoom(contents, `
    await frame();
    return [text(body).includes('Le ésoir'), document.querySelector('.caret-readout').dataset.composing];
  `);
  assert.deepEqual(committed, [true, 'false']);
  // The blank review sample now lives for the whole session.
  await replace(contents, 'body', '');
  await runInRoom(contents, `
    const exit = [...document.querySelectorAll('.writing-review nav button')].find((button) => button.textContent === 'Writing room');
    exit.focus();
    exit.click();
    await frame();
  `);
}

async function verifyInstrument(window, capture) {
  const contents = window.webContents;
  await replace(contents, 'title', 'Carnet du soir');
  await key(contents, 'Enter');
  assert.equal(await runInRoom(contents, 'return document.activeElement === body;'), true);
  await contents.insertText('First');
  await key(contents, 'Enter');
  await key(contents, 'Enter');
  await contents.insertText('third');
  assert.equal(await bodyText(contents), 'First\n\nthird');
  await key(contents, 'Home');
  assert.equal(await runInRoom(contents, 'return offset(body);'), 7);
  await key(contents, 'End', 8);
  assert.equal(await runInRoom(contents, 'return getSelection().toString();'), 'third');
  await key(contents, 'Delete');
  assert.equal(await bodyText(contents), 'First\n\n');

  await replace(contents, 'body', 'Undo this.');
  await key(contents, 'Home');
  await contents.insertText('Before. ');
  await key(contents, 'z', 2);
  assert.equal(await bodyText(contents), 'Undo this.');
  await key(contents, 'y', 2);
  assert.equal(await bodyText(contents), 'Before. Undo this.');

  await checkMouseSelection(contents);
  await verifyNativeClipboard(contents);
  await replace(contents, 'body', 'Cafe\u0301 — شُبّاك');
  await runInRoom(contents, 'move(body, 5);');
  await key(contents, 'ArrowLeft');
  assert.equal(await runInRoom(contents, 'return offset(body);'), 3);
  await key(contents, 'Delete');
  assert.equal(await bodyText(contents), 'Caf — شُبّاك');
  await replace(contents, 'body', 'شُبّاك');
  await runInRoom(contents, 'move(body, 0);');
  await key(contents, 'Delete');
  assert.equal(await bodyText(contents), 'بّاك');
  await replace(contents, 'body', multilingual);
  await key(contents, 'ArrowUp', 2);
  assert.ok(await runInRoom(contents, 'return offset(body) < text(body).length;'));
  await key(contents, 'ArrowRight', 2);
  await runInRoom(contents, `move(body, 4); await frame();`);
  await capture(contents, 'instrument-writing');
  await checkDiagnostic(contents, window, capture);
  assert.deepEqual(await runInRoom(contents, 'return [text(title), text(body), document.activeElement === body, offset(body)];'),
    ['Carnet du soir', multilingual, true, 4]);

  const size = window.getContentSize();
  window.setContentSize(480, 720);
  await replace(contents, 'title', 'Carnet du soir, ou les petites choses que la pluie nous laisse derrière la fenêtre');
  const wrapped = await runInRoom(contents, 'await frame(); return title.clientHeight > 1.5 * parseFloat(getComputedStyle(title).lineHeight);');
  assert.equal(wrapped, true);
  await capture(contents, 'instrument-wrapped-title');
  window.setContentSize(...size);
  await checkLongDocument(contents);

  const scroll = await runInRoom(contents, `
    const stage = body.closest('[data-writing-scrollport]');
    stage.scrollTop = 550;
    await frame();
    const expected = stage.scrollTop;
    document.querySelector('.room-review-trigger').focus();
    document.querySelector('.room-review-trigger').click();
    await frame();
    document.querySelector('.writing-review nav button:last-child').click();
    await frame();
    return [expected, document.querySelector('.arrival-layer').scrollTop];
  `);
  assert.ok(scroll[0] > 0 && Math.abs(scroll[0] - scroll[1]) < 2);
}

module.exports = { verifyInstrument, verifyNativeClipboard, runInRoom, key, replace, bodyText, checkLongDocument };
