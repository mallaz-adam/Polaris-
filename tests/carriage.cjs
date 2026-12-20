const assert = require('node:assert/strict');

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** The optional typewriter cursor: exact, still while the paper moves, and never at the cost of reading. */
async function verifyCarriage(window) {
  const contents = window.webContents;
  const send = (method, params) => contents.debugger.sendCommand(method, params);
  const run = (source) => contents.executeJavaScript(`(async () => {
    const frame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const until = async (test, label) => {
      const deadline = performance.now() + 9000;
      while (!test()) { if (performance.now() > deadline) throw new Error('Unsettled: ' + label); await frame(); }
    };
    const q = (selector) => document.querySelector(selector);
    const room = q('.writing-room'), body = q('.room-prose'), port = q('[data-writing-scrollport]');
    const open = async (section) => {
      if (q('.control-panel').dataset.open !== 'true') q('[data-tool="appearance"]').click();
      await frame(); q('[data-section="' + section + '"]').click(); await frame();
    };
    const close = async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true })); await frame(); };
    const end = () => {
      body.focus();
      const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
      let last; while (walker.nextNode()) if (walker.currentNode.length) last = walker.currentNode;
      getSelection().collapse(last, last.length);
    };
    const shown = () => q('.carriage-stage')?.dataset.shown !== undefined;
    const at = () => { const r = q('.carriage-slide').getBoundingClientRect(); return [r.x, r.y]; };
    const ember = () => { const r = q('.live-ember').getBoundingClientRect(); return [r.x + 2.5, r.y + 4]; };
    const still = async () => { let last; do { last = at() + ',' + port.scrollTop; await pause(120); } while (last !== at() + ',' + port.scrollTop); };
    const layout = () => JSON.stringify([...document.querySelectorAll('.manuscript-field, .room-toolbar')].map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }));
    ${source}
  })()`);
  const type = async (text, gap = 20) => { for (const letter of text) { await send('Input.insertText', { text: letter }); await delay(gap); } };
  const aligned = async (label) => {
    const [machine, mark, visible] = await run(`await still(); await until(shown, '${label}'); await still(); return [at(), ember(), shown()];`);
    assert.ok(visible, `${label}: hidden`);
    assert.ok(Math.abs(machine[0] - mark[0]) < .6 && Math.abs(machine[1] - mark[1]) < 1.1, `${label}: carriage ${machine}, Ember ${mark}`);
  };

  await run(`await until(() => { q('.entrance-skip')?.click(); return !q('.entrance-overlay') && q('.room-prose'); }, 'entrance'); await document.fonts.ready; body.focus();`);
  await send('Input.insertText', { text: 'It left a little after midnight, with one lamp lit and nobody on the platform to see it go.\n\nThe words always arrive late' });
  assert.equal(await run(`return q('.carriage');`), null, 'Off until it is chosen');

  // Choosing it turns on Typewriter Flow and moves no words.
  await run(`await open('instrument'); if (q('[data-option="flow"] input').checked) throw new Error('Flow was already on');`);
  const pick = (name) => run(`[...document.querySelectorAll('.cursor-options button')].find((b) => b.textContent === '${name}').click(); await frame();`);
  await pick('Typewriter');
  assert.equal(await run(`return q('[data-option="flow"] input').checked;`), true);
  await run(`q('[data-option="flow"] input').click(); await frame();`);
  const withMachine = await run('return [layout(), port.scrollHeight, port.scrollWidth];');
  await pick('Amber Ember');
  assert.deepEqual(await run('return [layout(), port.scrollHeight, port.scrollWidth];'), withMachine);
  await pick('Typewriter');
  await run(`await close(); end();`);
  await aligned('After choosing it');
  await type(', like passengers');
  await aligned('After typing');
  assert.deepEqual(await run(`const c = q('.carriage'); return [c.ariaHidden, getComputedStyle(c).pointerEvents];`), ['true', 'none']);

  // The mechanism: one hammer that never queues, rollers that turn as far as they travel, a stop that warns of the margin.
  const wheel = () => run(`await still(); const m = new DOMMatrix(getComputedStyle(q('.carriage-roller')).transform); return [at()[0], Math.atan2(m.b, m.a)];`);
  const before = await wheel();
  await type('abc', 5);
  assert.equal(await run(`await frame(); return q('.carriage-hammer').getAnimations().length;`), 1);
  const after = await wheel();
  const turn = (after[0] - before[0]) / 3.1 - (after[1] - before[1]);
  assert.ok(Math.abs(turn - Math.round(turn / (2 * Math.PI)) * 2 * Math.PI) < .06, `Rollers slipped ${turn}`);
  assert.equal(await run(`return q('.carriage-rail').hasAttribute('data-near');`), false);
  for (let i = 0; i < 90 && !await run(`await frame(); return q('.carriage-rail').hasAttribute('data-near');`); i++) await type('i', 0);
  const left = await run(`await still(); return body.getBoundingClientRect().right - at()[0];`);
  assert.ok(left > 0 && left < 74.5, `The stop lit ${left} px before the margin`);

  // A new line: the paper rises, the rail stays, and the carriage sweeps back without passing the margin.
  await type('\nOne more line so the page has somewhere to go\n', 12);
  await run(`await still(); window.path = []; window.watching = true;
    const rail = q('.carriage-rail'); const watch = () => { path.push([rail.getBoundingClientRect().y, port.scrollTop, at()[0], shown()]); if (watching) requestAnimationFrame(watch); }; watch();`);
  await type('and here it comes', 25);
  await delay(350);
  await send('Input.insertText', { text: '\n' });
  const path = await run(`await pause(200); await still(); window.watching = false; return path;`);
  assert.ok(path.every((p) => p[3]), 'The carriage blinked while the paper rose');
  const spread = (index) => Math.max(...path.map((p) => p[index])) - Math.min(...path.map((p) => p[index]));
  assert.ok(spread(1) > 20, `The paper rose ${spread(1)} px`);
  assert.ok(spread(0) < 1.5, `The rail moved ${spread(0)} px`);
  const margin = await run('return body.getBoundingClientRect().left;');
  assert.ok(Math.min(...path.map((p) => p[2])) > margin - .6, 'The carriage passed the margin');
  await aligned('After a new line');

  // Scrolling by hand: it steps aside and comes back to the line.
  await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 500, y: 450, deltaX: 0, deltaY: -60 });
  await run(`await until(() => !shown(), 'stepping aside'); await until(shown, 'coming back');`);
  await aligned('After scrolling');
  await run(`const { focusNode, focusOffset } = getSelection(); getSelection().extend(body.firstChild, 3); await until(() => !shown(), 'a selection'); getSelection().collapse(focusNode, focusOffset); await until(shown, 'after a selection');`);

  // Another direction, and text in the middle of the page.
  await type('كتبت قبل النوم');
  await aligned('In Arabic');
  await run(`getSelection().collapse(body.firstChild, 30); await until(() => q('.carriage-stage').hasAttribute('data-amid'), 'words below');`);
  await aligned('In the middle');
  await run('end();');

  // Read the page behind the words at full light. The words themselves are made transparent for the picture.
  const luminance = ([r, g, b]) => [r, g, b].map((v) => v / 255).map((v) => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
    .reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
  const contrast = (a, b) => (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
  await type('\nwords in the light');
  await run(`await open('instrument'); const r = q('.cursor-options input[type=range]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(r, '50'); r.dispatchEvent(new Event('input', { bubbles: true })); await close();`);
  const measured = {};
  for (const [index, name] of ['midnight', 'parchment', 'forest', 'sepia'].entries()) {
    await run(`await open('atmosphere'); q('.atmospheres button:nth-child(${index + 1})').click(); await close(); end(); await pause(60); await until(shown, 'shown'); await still(); await pause(300);`);
    await type('.');
    await run('await pause(160); await still();');
    const hidden = await contents.insertCSS('.room-veil > div, .room-light > div, .carriage-light { opacity: 1 !important; transition: none !important; } .manuscript-field, .manuscript-field * { color: transparent !important; caret-color: transparent !important; } .live-ember { visibility: hidden; }');
    const spot = await run(`await frame(); const veil = q('.room-veil > div');
      return { at: at(), veil: veil.getBoundingClientRect().bottom, rest: parseFloat(getComputedStyle(veil).getPropertyValue('--rest')) / 100, page: getComputedStyle(room).backgroundColor.match(/[\\d.]+/g).slice(0, 3).map(Number) };`);
    assert.ok(spot.rest > 0 && spot.veil < spot.at[1] - 20, JSON.stringify(spot));
    const ink = (await run(`const p = document.createElement('i'); p.style.color = 'var(--prose)'; room.append(p); const c = getComputedStyle(p).color; p.remove(); return c;`)).match(/[\d.]+/g).slice(0, 3).map(Number);
    const picture = await contents.capturePage({ x: Math.max(0, Math.round(spot.at[0] - 200)), y: Math.round(spot.at[1] - 220), width: 400, height: 210 });
    const { width, height } = picture.getSize();
    const pixels = picture.toBitmap();
    const row = pixels.length / height;
    let least = Infinity;
    for (let y = 0; y < height; y += 2) for (let x = 0; x < width; x += 2) {
      const p = Math.floor(y * row) + x * 4;
      // Earlier lines rest under the veil, so their ink is mixed with the page as much as the veil covers them.
      const rest = spot.rest * Math.min(1, Math.max(0, (spot.veil - (spot.at[1] - 220 + y * 210 / height)) / 250));
      least = Math.min(least, contrast(luminance(ink.map((v, i) => v * (1 - rest) + spot.page[i] * rest)), luminance([pixels[p + 2], pixels[p + 1], pixels[p]])));
    }
    measured[name] = Number(least.toFixed(2));
    await contents.removeInsertedCSS(hidden);
  }
  assert.ok(Object.values(measured).every((least) => least >= 4.5), JSON.stringify(measured));

  // Reduced motion: the same place, at once.
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await run('end(); await still(); window.stops = new Set(); window.watching = true; const watch = () => { stops.add(at()[0].toFixed(1)); if (watching) requestAnimationFrame(watch); }; watch();');
  await send('Input.insertText', { text: ' at once' });
  assert.ok(await run('await pause(300); window.watching = false; return stops.size;') <= 2);
  await send('Emulation.setEmulatedMedia', { features: [] });

  // A long manuscript keeps its speed, and the choice returns after a restart.
  const passage = 'The rain gathered at the edge of the roof and fell, drop by drop, into the rosemary. '.repeat(30);
  await send('Input.insertText', { text: `\n${`${passage}\n`.repeat(36)}` });
  const length = await run(`await still(); window.lag = [];
    body.addEventListener('input', () => { const t = performance.now(); requestAnimationFrame(() => requestAnimationFrame(() => lag.push(performance.now() - t))); }); return body.textContent.length;`);
  await type('and the long page kept pace with the hand', 40);
  const [median, p95] = await run('lag.sort((a, b) => a - b); return [lag[lag.length >> 1], lag[Math.floor(lag.length * .95)]];');
  await aligned('In a long manuscript');
  assert.ok(p95 < 60, `${median} and ${p95} ms`);
  console.log(`Writing with the typewriter cursor: rail within ${spread(0).toFixed(2)} px while the paper rose ${spread(1).toFixed(0)} px; least contrast at full light ${JSON.stringify(measured)}; at ${length} units, second frame after ${median.toFixed(1)} ms median and ${p95.toFixed(1)} ms p95.`);
  await delay(1300);
  contents.reload();
  await delay(1000);
  await run(`await until(() => { q('.entrance-skip')?.click(); return !q('.entrance-overlay') && q('.room-prose'); }, 'entrance'); await until(shown, 'the typewriter after a restart');`);
  await aligned('After a restart');
}

module.exports = { verifyCarriage };
