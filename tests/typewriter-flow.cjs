const assert = require('node:assert/strict');
const { key, bodyText, verifyNativeClipboard } = require('./writing-instrument.cjs');

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Everyday writing: a chosen painting behind the page, and Typewriter Flow. */
async function verifyFlow(window) {
  const contents = window.webContents;
  const send = (method, params) => contents.debugger.sendCommand(method, params);
  const run = (source) => contents.executeJavaScript(`(async () => {
    const frame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const until = async (test, limit = 9000) => {
      const deadline = performance.now() + limit;
      while (!test()) { if (performance.now() > deadline) throw new Error('Unsettled: ' + test); await frame(); }
    };
    const q = (selector) => document.querySelector(selector);
    const room = q('.writing-room'), body = q('.room-prose'), port = q('[data-writing-scrollport]');
    const open = async (section) => {
      if (q('.control-panel').dataset.open !== 'true') q('[data-tool="appearance"]').click();
      await frame(); q('[data-section="' + section + '"]').click(); await frame();
    };
    const close = async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true })); await frame(); };
    const end = () => { body.focus(); getSelection().selectAllChildren(body); getSelection().collapseToEnd(); };
    // Where the insertion line sits, as a share of the space below the toolbar.
    const caret = () => {
      const { focusNode, focusOffset } = getSelection();
      const range = new Range(); range.setStart(focusNode, focusOffset); range.collapse(true);
      let rect = [...range.getClientRects()].find((r) => r.height);
      if (!rect) { // An empty line: measure its line break instead
        const next = focusNode instanceof Text ? (focusOffset < focusNode.length ? focusNode : focusNode.nextSibling) : focusNode.childNodes[focusOffset];
        if (next instanceof Text) { const n = next === focusNode ? focusOffset : 0; range.setStart(next, n); range.setEnd(next, n + 1); rect = [...range.getClientRects()].find((r) => r.height); }
        else rect = next?.getBoundingClientRect();
      }
      if (!rect) throw new Error('No caret at ' + focusNode.nodeName + ' ' + focusOffset + ' ' + body.innerHTML.slice(-60));
      return rect;
    };
    const place = () => {
      const top = q('.room-toolbar').getBoundingClientRect().bottom, rect = caret();
      return (rect.top + rect.height / 2 - top) / (port.getBoundingClientRect().top + port.clientHeight - top);
    };
    const still = async () => { let last; do { last = port.scrollTop; await new Promise((r) => setTimeout(r, 120)); } while (last !== port.scrollTop); };
    ${source}
  })()`);
  const type = async (text, pause = 18) => {
    for (const letter of text) {
      await key(contents, letter === '\n' ? 'Enter' : /[a-z]/i.test(letter) ? letter : 'a', 0, letter === '\n' ? undefined : letter);
      await delay(pause);
    }
  };

  await run(`await until(() => { q('.entrance-skip')?.click(); return !q('.entrance-overlay') && q('.room-prose'); }); await document.fonts.ready;`);

  // A painting chosen in Appearance appears in everyday writing and moves none of the words.
  const layout = `JSON.stringify([...document.querySelectorAll('.manuscript-field, .room-toolbar')].map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }))`;
  const paintings = await run(`return Boolean(await open('atmosphere') ?? q('.painting-options'));`);
  assert.equal(await run(`return q('.living-canvas');`), null, 'Nothing is loaded before a painting is chosen');
  if (paintings) {
    const before = await run(`return ${layout};`);
    await run(`[...document.querySelectorAll('.painting-options button')].find((b) => b.textContent === 'The Forgotten City').click();
      await until(() => q('[data-scene="city"]')?.scene?.inspect().shown);`);
    assert.equal(await run(`return ${layout};`), before);
    assert.deepEqual(await run(`const c = q('[data-scene="city"]'); await until(() => getComputedStyle(c).opacity === '1');
      return [c.scene.inspect().running, c.ariaHidden, getComputedStyle(room).backgroundColor];`), [true, 'true', 'rgba(0, 0, 0, 0)']);
  }

  // Without Typewriter Flow nothing changes. With it, the line being written settles near the middle.
  await run(`await open('instrument'); q('[data-option="flow"] input').click(); await close(); body.focus();`);
  await type('one\ntwo\nthree\nfour\nfive\nsix\nseven\neight\nnine\nten\neleven\ntwelve\n');
  assert.ok(await run('await still(); return port.scrollTop;') > 50);
  let at = await run('return place();');
  assert.ok(at > .33 && at < .56, `The line rests at ${at}`);

  // Letters within a line never move the page. A wrap glides: many small steps in one direction, with the Ember on its line.
  const steady = await run('return port.scrollTop;');
  await type('a few quiet words');
  assert.equal(await run('return port.scrollTop;'), steady, 'The page moved between letters');
  await run(`window.flow = []; window.flowing = true;
    const watch = () => {
      const ember = q('.live-ember'), rect = caret();
      flow.push([port.scrollTop, performance.now(), ember.hidden ? null : ember.getBoundingClientRect().top - rect.bottom]);
      if (flowing) requestAnimationFrame(watch);
    }; watch();`);
  await type(' that run on until the line is full and has to turn, then go on and on until it turns once more, and again after that', 24);
  const glide = await run('await still(); window.flowing = false; return flow;');
  const steps = glide.slice(1).map(([top], n) => top - glide[n][0]).filter(Boolean);
  assert.ok(steps.length > 12, `Only ${steps.length} steps`);
  assert.ok(steps.every((step) => step > -.9 && step < 12), `Steps ${Math.min(...steps)} to ${Math.max(...steps)}`);
  const embers = glide.map(([, , gap]) => gap).filter((gap) => gap !== null).sort((a, b) => a - b);
  const apart = embers[Math.floor(embers.length * .98)] - embers[Math.floor(embers.length * .02)];
  assert.ok(embers.length > glide.length * .8 && apart < 2, `The Ember strayed ${apart} px and showed in ${embers.length} of ${glide.length} frames`);

  // Scrolling by hand wins at once, even during a glide, and the page stays where it was put.
  await type('\n\n\n', 5);
  const wheel = { type: 'mouseWheel', x: 500, y: 450, deltaX: 0, deltaY: -260 };
  const middle = await run('return port.scrollTop;');
  await send('Input.dispatchMouseEvent', wheel);
  await delay(700);
  const held = await run('return port.scrollTop;');
  assert.ok(held < middle - 100, `${middle} to ${held}`);
  await delay(500);
  assert.equal(await run('return port.scrollTop;'), held, 'The page pulled back against the writer');
  await type('again');
  at = await run('await still(); return place();');
  assert.ok(at > .33 && at < .56, `Writing returned to ${at}`);

  // Dragging the scrollbar wins as well, from the middle of a glide, until the next word.
  const mouse = (type, y, buttons) => send('Input.dispatchMouseEvent', { type, x: bar.x, y, button: type === 'mouseMoved' && !buttons ? 'none' : 'left', buttons, clickCount: type === 'mouseMoved' ? 0 : 1 });
  await type('\n\n\n', 5);
  const bar = await run(`const r = port.getBoundingClientRect(), width = port.offsetWidth - port.clientWidth; // Its arrows are as tall as it is wide
    const track = port.clientHeight - 2 * width, middle = (port.scrollTop + port.clientHeight / 2) / port.scrollHeight;
    return { x: r.right - width / 2, y: r.top + width + track * middle, width, top: port.scrollTop };`);
  assert.ok(bar.width > 4, 'The scrollbar takes real space');
  await mouse('mouseMoved', bar.y, 0);
  await mouse('mousePressed', bar.y, 1);
  for (let step = 1; step <= 10; step++) { await mouse('mouseMoved', bar.y - step * 6, 1); await delay(16); }
  const dragged = await run('await still(); return port.scrollTop;');
  assert.ok(dragged < bar.top - 20, `Dragged from ${bar.top} to ${dragged}`);
  await delay(400);
  assert.equal(await run('return port.scrollTop;'), dragged, 'The page moved while the scrollbar was held');
  await mouse('mouseReleased', bar.y - 60, 0);
  await delay(400);
  assert.equal(await run('await still(); return port.scrollTop;'), dragged, 'The page pulled back after the scrollbar');
  await run('body.focus(); end();');
  await type('onward');
  at = await run('await still(); return place();');
  assert.ok(at > .33 && at < .56, `After the scrollbar, writing returned to ${at}`);

  // Arrow keys and selection stay native, and a visible caret does not drag the page along.
  const top = await run('return port.scrollTop;');
  await key(contents, 'ArrowUp'); await key(contents, 'ArrowUp'); await key(contents, 'ArrowDown');
  await delay(300);
  assert.equal(await run('return port.scrollTop;'), top);
  await key(contents, 'ArrowLeft', 8); await key(contents, 'ArrowLeft', 8);
  assert.equal(await run('return getSelection().toString().length;'), 2);
  await run('end(); await still();');

  // Undo and redo, a long paste, another script and an unfinished composition.
  const written = await bodyText(contents);
  await type('undone');
  contents.undo(); await delay(300);
  const undone = await bodyText(contents);
  assert.ok(undone.length < written.length + 6);
  contents.redo(); await delay(300);
  assert.equal(await bodyText(contents), `${written}undone`);
  const passage = `\n${'The rain gathered at the edge of the roof and fell, drop by drop, into the rosemary. '.repeat(30)}\n`;
  await send('Input.insertText', { text: passage });
  at = await run('await still(); return place();');
  assert.ok(at > .33 && at < .56, `After a long paste the line rests at ${at}`);
  await send('Input.insertText', { text: 'كتبت هذه الكلمات قبل النوم' });
  await run('await still();');
  const composing = await run('return port.scrollTop;');
  await send('Input.imeSetComposition', { text: 'にほん', selectionStart: 3, selectionEnd: 3 });
  await delay(250);
  assert.equal(await run('return port.scrollTop;'), composing, 'The page moved during composition');
  await send('Input.insertText', { text: '日本' });
  assert.ok((await bodyText(contents)).includes('كتبت هذه الكلمات قبل النوم日本'));

  // A real Ctrl+V through the Windows clipboard, which is put back afterwards.
  if (process.env.POLARIS_NATIVE_CLIPBOARD === '1') {
    const kept = await bodyText(contents);
    await verifyNativeClipboard(contents, passage);
    at = await run('await still(); return place();');
    assert.ok(at > .33 && at < .56, `After Ctrl+V the line rests at ${at}`);
    await key(contents, 'a', 2);
    await send('Input.insertText', { text: kept });
  }

  // The same line stays in place through a resize, and interface panels do not move the words.
  await run('await still();');
  for (const [width, height] of [[820, 620], [1106, 900]]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    at = await run('await frame(); await still(); return place();');
    assert.ok(at > .3 && at < .6, `At ${width} the line rests at ${at}`);
  }
  const words = await run(`return JSON.stringify(body.getBoundingClientRect());`);
  assert.equal(await run(`await open('typography'); await frame(); const now = JSON.stringify(body.getBoundingClientRect()); await close(); return now;`), words);

  // Reduced motion: the same place, without a glide.
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await run(`end(); window.places = new Set(); port.addEventListener('scroll', () => places.add(port.scrollTop));`);
  await type('\n\n', 120);
  assert.ok(await run('await still(); return places.size;') <= 2, 'Reduced motion still glides');
  at = await run('return place();');
  assert.ok(at > .33 && at < .56, `${at}`);
  await send('Emulation.setEmulatedMedia', { features: [] });

  // A long manuscript keeps its typing speed, and both choices return after a restart.
  await send('Input.insertText', { text: `\n${passage.repeat(36)}` });
  const speed = await run(`await still(); window.lag = [];
    body.addEventListener('input', () => { const t = performance.now(); requestAnimationFrame(() => lag.push(performance.now() - t)); }); return body.textContent.length;`);
  await type('and the long page kept pace with the hand that wrote it', 30);
  const [median, p95] = await run('lag.sort((a, b) => a - b); return [lag[lag.length >> 1], lag[Math.floor(lag.length * .95)]];');
  console.log(`Writing with Typewriter Flow at ${speed} units: median ${median.toFixed(1)} ms and p95 ${p95.toFixed(1)} ms; largest step ${Math.max(...steps).toFixed(1)} px, Ember within ${apart.toFixed(2)} px.`);
  assert.ok(p95 < 50);
  // What the writer sees is what was saved: the same text on disk and the same height on the page.
  const kept = `return [(await window.polarisDesktop.openLibrary()).manuscript.body, body.offsetHeight];`;
  await delay(1200);
  const stored = await run(kept);
  assert.ok(stored[0].endsWith('the hand that wrote it'));
  contents.reload();
  await delay(1200);
  await run(`await until(() => { q('.entrance-skip')?.click(); return !q('.entrance-overlay') && q('.room-prose'); });`);
  assert.ok(JSON.stringify(await run(`await document.fonts.ready; ${kept}`)) === JSON.stringify(stored), 'The manuscript changed across a restart');
  assert.equal(await run(`return room.dataset.flow;`), 'true');
  if (paintings) await run(`await until(() => q('[data-scene="city"]')?.scene?.inspect().shown);`);
}

module.exports = { verifyFlow };
