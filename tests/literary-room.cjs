const assert = require('node:assert/strict');
const { runInRoom, key, bodyText } = require('./writing-instrument.cjs');

const phrase = 'the price of the fare';

async function verifyLiteraryRoom(window) {
  const contents = window.webContents;
  const run = (source) => runInRoom(contents, `
    const port = body?.closest('[data-writing-scrollport]');
    const room = body?.closest('.writing-room');
    const named = (name) => [...document.querySelectorAll('button')].find((button) => button.textContent === name);
    const caret = () => {
      const { focusNode, focusOffset } = getSelection();
      const range = new Range();
      range.setStart(focusNode, focusOffset);
      range.collapse(true);
      return range.getBoundingClientRect();
    };
    const values = () => {
      const css = getComputedStyle(body);
      return [css.fontSize, css.lineHeight, body.clientWidth, parseFloat(getComputedStyle(title).marginBottom)];
    };
    const ember = async () => {
      const marker = room.querySelector('.live-ember');
      await Promise.all(marker.getAnimations({ subtree: true }).map((animation) => animation.finished.catch(() => {})));
      await frame();
      const box = marker.getBoundingClientRect();
      const at = caret();
      const line = parseFloat(getComputedStyle(body).lineHeight);
      return { hidden: marker.hidden, x: Math.abs(box.x + box.width / 2 - at.x),
        y: Math.abs(box.y - (at.y + (at.height + line) / 2 - 4)) };
    };
    ${source}
  `);
  // Real pointer input, so keeping editor focus is part of the check.
  const press = async (find) => {
    const point = await run(`
      const element = ${find};
      element.scrollIntoView({ block: 'nearest' });
      await Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => {})));
      await frame();
      const box = element.getBoundingClientRect();
      const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      if (!element.contains(document.elementFromPoint(at.x, at.y))) throw new Error('Covered: ' + element.textContent);
      return at;
    `);
    for (const type of ['mousePressed', 'mouseReleased']) {
      await contents.debugger.sendCommand('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 });
    }
    await run('await frame();');
  };
  const viewport = (width, height) => contents.debugger.sendCommand('Emulation.setDeviceMetricsOverride', {
    width, height, deviceScaleFactor: 1, mobile: false,
  });
  const profile = async (id) => {
    await press(`document.querySelector('[data-tool="appearance"]')`);
    await press(`document.querySelector('[data-section="typography"]')`);
    await press(`document.querySelector('[data-preset="${id}"]')`);
    await key(contents, 'Escape');
    assert.equal(await run('return room.dataset.typography;'), id);
  };
  const aligned = async (label) => {
    const state = await run('return ember();');
    assert.equal(state.hidden, false, `${label}: Ember hidden`);
    assert.ok(state.x < 1 && state.y < 1, `${label}: ${JSON.stringify(state)}`);
  };

  await run(`
    const deadline = performance.now() + 6000;
    while (document.querySelector('.entrance-overlay')) {
      if (performance.now() > deadline) throw new Error('Entrance did not finish');
      document.querySelector('.entrance-skip')?.click();
      await frame();
    }
    await document.fonts.ready;
  `);
  // The normal writing room never carries the candidates.
  assert.equal(await run('return room.dataset.literary ?? null;'), null);
  await viewport(1106, 900);
  await run(`document.querySelector('.room-review-trigger').click();`);
  await run(`named('Reading comparison').click();`);

  const original = await bodyText(contents);
  const index = original.indexOf(phrase) + phrase.length;
  await run(`body.focus(); move(body, ${index}); port.scrollTop += caret().top - 640; await frame(); window.literaryBody = body;`);

  const gaps = {};
  for (const [id, before, after] of [
    ['philosopher', ['21px', '38.85px', 690], ['21px', '38.85px', 690]],
    ['novelist', ['23px', '40.48px', 628], ['23px', '37.26px', 628]],
  ]) {
    await profile(id);
    const start = await run('return { values: values(), y: caret().top };');
    assert.deepEqual(start.values.slice(0, 3), before);
    await press(`named('Refined')`);
    const refined = await run(`return { values: values(), y: caret().top, at: offset(body),
      focused: document.activeElement === body, same: body === window.literaryBody };`);
    assert.deepEqual(refined.values.slice(0, 3), after);
    gaps[id] = [start.values[3], refined.values[3]];
    assert.deepEqual([refined.at, refined.focused, refined.same], [index, true, true]);
    assert.ok(Math.abs(refined.y - start.y) < 2, `${id} moved from ${start.y} to ${refined.y}`);
    await aligned(`${id} refined`);

    // Continue the sentence, then take it back.
    await contents.insertText(', paid twice');
    await aligned(`${id} after typing`);
    assert.equal(await bodyText(contents), original.slice(0, index) + ', paid twice' + original.slice(index));
    await key(contents, 'z', 2);
    assert.equal(await bodyText(contents), original);

    // A backward selection survives both directions of the comparison.
    const selected = await run(`
      move(body, ${index});
      const { focusNode, focusOffset } = getSelection();
      getSelection().setBaseAndExtent(focusNode, focusOffset, focusNode, focusOffset - 4);
      return getSelection().toString();
    `);
    for (const choice of ['Original', 'Refined', 'Original']) {
      await press(`named('${choice}')`);
      assert.deepEqual(await run('const s = getSelection(); return [s.toString(), s.anchorOffset > s.focusOffset];'), [selected, true]);
    }
    await run(`move(body, ${index}); await frame();`);
    await aligned(`${id} original`);
    const returned = await run('return caret().top;');
    assert.ok(Math.abs(returned - start.y) < 2, `${id} returned to ${returned} from ${start.y}`);
  }
  assert.ok(gaps.philosopher[1] > gaps.philosopher[0] && gaps.novelist[1] === gaps.novelist[0], JSON.stringify(gaps));

  // Painted ink, including vocalized Arabic and stacked French capitals, must fit between lines.
  await press(`named('Refined')`);
  for (const id of ['philosopher', 'novelist']) {
    await profile(id);
    const ink = await run(`
      const css = getComputedStyle(body);
      const pen = document.createElement('canvas').getContext('2d');
      const measure = (font, sample) => {
        pen.font = font;
        const box = pen.measureText(sample);
        return box.actualBoundingBoxAscent + box.actualBoundingBoxDescent;
      };
      return { line: parseFloat(css.lineHeight), overflow: getComputedStyle(body).overflow,
        arabic: measure(css.fontSize + ' ' + css.fontFamily, 'هَلْ تَذْكُرُ ذٰلِكَ المَساءَ؟ الرَّصيفِ لِلِّ'),
        french: measure(css.fontSize + ' ' + css.fontFamily, 'ÉÀÔÇ déjà ç œ « j’ai » gjpqy') };
    `);
    assert.equal(ink.overflow, 'visible');
    assert.ok(ink.arabic < ink.line && ink.french < ink.line, `${id} ${JSON.stringify(ink)}`);
    console.log(`Writing literary ${id}: title gap ${gaps[id].join(' to ')}px, line ${ink.line}px, ink Arabic ${ink.arabic.toFixed(1)}px, French ${ink.french.toFixed(1)}px.`);
  }

  await press(`document.querySelector('[data-tool="appearance"]')`);
  await press(`document.querySelector('[data-section="atmosphere"]')`);
  await press(`document.querySelector('.atmospheres button:nth-child(2)')`);
  await key(contents, 'Escape');
  await run(`body.focus(); move(body, ${index}); await frame();`);
  assert.equal(await run('return room.dataset.atmosphere;'), 'parchment');
  await aligned('parchment');

  await run(`named('Full preview').click(); await frame();`);
  await viewport(480, 720);
  for (const id of ['philosopher', 'novelist']) {
    await profile(id);
    await run(`body.focus(); move(body, ${index}); caret(); port.scrollTop += caret().top - 360; await frame();`);
    assert.equal(await run(`return body.scrollWidth <= body.clientWidth && title.scrollWidth <= title.clientWidth
      && port.scrollWidth === port.clientWidth;`), true, `${id} narrow`);
    await aligned(`${id} narrow`);
  }
  await contents.debugger.sendCommand('Emulation.clearDeviceMetricsOverride');
}

module.exports = { verifyLiteraryRoom };
