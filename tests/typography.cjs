const assert = require('node:assert/strict');
const { runInRoom, key, replace, bodyText } = require('./writing-instrument.cjs');

const passage = 'At dusk, the station clock was seven minutes slow. I knew this because my mother had set her watch by the radio, and she was never early for anything.\n\n' +
  '« Tu te souviens de l’été à Fès ? » she asked. On the envelope, in her small, careful hand, she had written a single word — déjà.\n\n' +
  'هَلْ تَذْكُرُ ذٰلِكَ المَساءَ؟ كُنّا نَنْتَظِرُ القِطارَ، وَكانَ الضَّوْءُ يَنْحَسِرُ عَنِ الرَّصيفِ.\n\n' +
  'What does it mean to remember an hour exactly? A clock can give us the minute. It cannot tell us how long we stood there, each waiting for the other to speak.';
const essay = [
  'On the morning of the journey I found two timetables in the drawer. The earlier one was folded at the page for the little towns along the coast. A pencilled circle around the last train was all that remained of a plan we had made in April.',
  '“We have time,” she said. She turned the page and held it flat with the heel of her hand. The paper had softened at the folds. For a moment the light came through and I could read the hours for the return journey behind the hours of departure.',
  'How much of a decision belongs to the moment in which we make it? For months I had thought of leaving. I could name the day I bought my ticket, the price of the fare, even the colour of the clerk’s coat. I could not say at what point the idea of staying had ceased to be possible.',
  'Across the tracks a man in a blue shirt was moving a ladder from one end of the platform to the other. He stopped twice to rest. Each time he looked up, slowly, as though he had forgotten the height of the roof.',
  'Quand je lui ai demandé ce qu’elle lisait, elle a souri. « Rien, a-t-elle dit. Je regarde si nous aurons le temps de prendre un café. »',
  'The café had closed years ago. Where the counter had been, someone was growing mint in an old tin. There were four clean glasses on the sill.',
].join('\n\n');

async function fontsFor(contents, selector) {
  const { root } = await contents.debugger.sendCommand('DOM.getDocument');
  const { nodeId } = await contents.debugger.sendCommand('DOM.querySelector', { nodeId: root.nodeId, selector });
  const { fonts } = await contents.debugger.sendCommand('CSS.getPlatformFontsForNode', { nodeId });
  return fonts.filter((font) => font.isCustomFont && font.glyphCount).map((font) => font.familyName);
}

async function verifyTypography(window, capture) {
  const contents = window.webContents;
  const run = (source) => runInRoom(contents, `
    const port = body.closest('[data-writing-scrollport]');
    const room = body.closest('.writing-room');
    const click = async selector => { document.querySelector(selector).click(); await frame(); };
    const open = async () => {
      await click('[aria-label="Appearance"]');
      await click('[data-section="typography"]');
    };
    const choose = name => click('[data-preset="' + name + '"]');
    const close = () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable:true })); return frame(); };
    const focusY = () => { const r = new Range(); r.setStart(getSelection().focusNode, getSelection().focusOffset); r.collapse(true); return r.getBoundingClientRect().top; };
    ${source}
  `);
  const viewport = (width, height) => contents.debugger.sendCommand('Emulation.setDeviceMetricsOverride', {
    width, height, deviceScaleFactor: 1, mobile: false,
  });
  const press = async (selector) => {
    const point = await run(`
      const el = document.querySelector('${selector}');
      await Promise.all(el.closest('.room-toolbar').getAnimations({subtree:true}).map(a => a.finished));
      const rect = el.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    `);
    for (const type of ['mousePressed', 'mouseReleased']) {
      await contents.debugger.sendCommand('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 });
    }
    await run('await frame();');
  };
  try {
    await contents.debugger.sendCommand('DOM.enable');
    await contents.debugger.sendCommand('CSS.enable');
    await viewport(1180, 860);
    // Leave different preferences in two review manuscripts.
    await run(`await open(); await choose('novelist'); await click('[aria-label="Increase text size"]'); await close();
      await click('[aria-label="Sample manuscript"] button:nth-child(2)');`);
    assert.equal(await run('return room.dataset.typography;'), 'study');
    await run(`await open(); await choose('letter'); await close(); await click('[aria-label="Sample manuscript"] button');`);
    assert.deepEqual(await run('return [room.dataset.typography, parseFloat(getComputedStyle(body).fontSize)];'), ['novelist', 24.15]);
    await run('await click(".writing-review nav button:last-child");');
    assert.equal(await run('return room.dataset.typography;'), 'manuscript');
    await replace(contents, 'title', 'The hour we remember');
    await replace(contents, 'body', passage);
    await run(`move(body, 0); port.scrollTop = 0; await frame();
      while (room.hasAttribute('data-writing')) await new Promise(r => setTimeout(r, 100));`);
    for (const [id, heading, face, size, leading] of [
      ['manuscript', 'Cormorant Garamond', 'EB Garamond', 22, 1.85],
      ['philosopher', 'Literata', 'Literata', 21, 1.85],
      ['novelist', 'Crimson Pro', 'Crimson Pro', 23, 1.76],
      ['letter', 'Courier Prime', 'Courier Prime', 18, 1.95],
    ]) {
      const metrics = await run(`
        await open(); await choose('${id}'); await close(); await document.fonts.ready; await frame();
        const css = getComputedStyle(body);
        return [room.dataset.typography, parseFloat(css.fontSize), parseFloat(css.lineHeight), css.fontWeight,
          getComputedStyle(title).fontWeight, body.clientWidth, port.scrollTop, text(body)];
      `);
      assert.deepEqual(metrics, [id, size, Number((size * leading).toFixed(2)), '400', id === 'letter' ? '400' : '500', metrics[5], 0, passage]);
      const titleFonts = await fontsFor(contents, '.room-title');
      const bodyFonts = await fontsFor(contents, '.room-prose');
      // Windows can append the variable font's default subfamily to its name.
      assert.ok(titleFonts.some(name => name.startsWith(heading)), JSON.stringify(titleFonts));
      for (const family of [face, 'Noto Naskh Arabic']) {
        assert.ok(bodyFonts.some(name => name.startsWith(family)), JSON.stringify(bodyFonts));
      }
      console.log(`Writing typography ${id}: ${titleFonts.join(', ')} / ${bodyFonts.join(', ')} at ${size}px, ${metrics[5]}px column.`);
      await run('body.blur();');
      await capture(contents, 'typography-' + id);
    }
    await run(`await open(); await choose('philosopher');`);
    await capture(contents, 'typography-appearance');
    await run('await close();');
    await viewport(480, 720);
    for (const id of ['philosopher', 'novelist']) {
      assert.equal(await run(`await open(); await choose('${id}'); await close(); body.blur(); await frame();
        return body.scrollWidth <= body.clientWidth && port.scrollWidth === port.clientWidth && title.scrollWidth <= title.clientWidth;`), true);
      await capture(contents, 'typography-narrow-' + id);
    }
    await viewport(1180, 860);

    const chapter = passage + '\n\n' + essay + '\n\n';
    const long = Array.from({length: 50}, (_, i) => 'Notebook ' + (i + 1) + '\n\n' + chapter).join('');
    await replace(contents, 'body', long);
    const index = long.indexOf('decision', Math.floor(long.length / 2));
    await run(`
      window.originalEditor = body;
      move(body, ${index});
      port.scrollTop += focusY() - 400;
      await frame();
    `);
    const y = await run('return focusY();');
    assert.ok(Math.abs(y - 400) < 2, String(y));
    for (const id of ['philosopher', 'novelist']) {
      await press('[aria-label="Appearance"]');
      await run('await click(\'[data-section="typography"]\');');
      await press(`[data-preset="${id}"]`);
      const pos = await run(`
        const focused = document.activeElement === body;
        await close();
        return [body === window.originalEditor, focused, offset(body), focusY(), room.dataset.typography];
      `);
      assert.deepEqual(pos.slice(0, 3), [true, true, index]);
      assert.equal(pos[4], id);
      assert.ok(Math.abs(pos[3] - y) < 2, JSON.stringify(pos));
      await capture(contents, 'typography-long-' + id);
      await contents.insertText('quiet ');
      assert.equal(await bodyText(contents), long.slice(0, index) + 'quiet ' + long.slice(index));
      await run(`await open(); await choose('${id === 'philosopher' ? 'novelist' : 'philosopher'}'); await close();`);
      await key(contents, 'z', 2);
      assert.equal(await bodyText(contents), long);
      await key(contents, 'y', 2);
      assert.ok((await bodyText(contents)).includes('quiet decision'));
      await key(contents, 'z', 2);
      assert.equal(await bodyText(contents), long);
      await run(`move(body, ${index}); port.scrollTop += focusY() - 400; await frame();`);
    }
    const backward = await run(`
      const s = getSelection();
      const { focusNode, focusOffset } = s;
      s.setBaseAndExtent(focusNode, focusOffset + 8, focusNode, focusOffset);
      await frame();
      await open();
      document.querySelector('[data-preset="philosopher"]').focus();
      await choose('novelist');
      await click('[aria-label="Increase text size"]');
      await close();
      delete window.originalEditor;
      return [s.toString(), offset(body), s.anchorOffset > s.focusOffset, focusY(), room.querySelector('.room-toolbar').getBoundingClientRect().top];
    `);
    assert.deepEqual(backward.slice(0, 3), ['decision', index, true]);
    assert.ok(Math.abs(backward[3] - y) < 2, JSON.stringify(backward));
    assert.equal(backward[4], 0);
    console.log(`Writing reflow: ${long.length} UTF-16 units, backward selection at ${index}, line displacement ${Math.abs(backward[3]-y)} px.`);
    await run('await click(".room-review-trigger");');
    assert.deepEqual(await run('return [room.dataset.typography, parseFloat(getComputedStyle(body).fontSize)];'), ['novelist', 24.15]);
  } finally {
    await contents.debugger.sendCommand('Emulation.clearDeviceMetricsOverride');
  }
}

module.exports = { verifyTypography, passage };
