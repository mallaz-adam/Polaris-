const assert = require('node:assert/strict');

/** Choosing a scene from its picture, touching it, and writing beside it in peace. */
async function verifyScenes(window) {
  const contents = window.webContents;
  const send = (method, params) => contents.debugger.sendCommand(method, params);
  const run = (source) => contents.executeJavaScript(`(async () => {
    const frame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const q = (selector) => document.querySelector(selector);
    const until = async (test, label) => {
      const deadline = performance.now() + 12000;
      while (!test()) { if (performance.now() > deadline) throw new Error('Unsettled: ' + label); await frame(); }
    };
    const room = () => q('.writing-room');
    const host = (name) => q('[data-scene="' + name + '"]');
    const shown = (name) => host(name)?.hasAttribute('data-shown') && +getComputedStyle(host(name)).opacity > .995;
    const answers = (name) => { const s = host(name).scene.inspect(); return (s.rings ?? 0) + (s.leaves?.length ?? 0) + (s.loose ? s.loose[0] + s.loose[1] : 0) + (s.surge === undefined ? 0 : Math.max(...[s.surge].flat()) > .3 ? 1 : 0); };
    const open = async () => { if (q('.control-panel').dataset.open !== 'true') q('[data-tool="appearance"]').click(); await until(() => q('.control-panel .scene-cards'), 'the gallery'); await frame(); };
    const close = async () => { if (q('.control-panel').dataset.open === 'true') q('[data-tool="appearance"]').click(); await until(() => getComputedStyle(q('.control-panel')).visibility === 'hidden', 'the panel closed'); };
    // A page change starts a moment after its click. Settled means the page has changed and nothing has moved for several frames.
    const settled = async (page) => {
      await until(() => room().dataset.atmosphere === ['midnight', 'parchment', 'forest', 'sepia'][page - 1], 'page ' + page);
      let calm = 0;
      await until(() => (calm = document.getAnimations().some((a) => a.playState === 'running' && a.effect.getComputedTiming().iterations < 9) ? 0 : calm + 1) > 6, 'a still page');
    };
    ${source}
  })()`, true);
  const pointer = (type, x, y) => send('Input.dispatchMouseEvent', { type, x, y, ...(type !== 'mouseMoved' && { button: 'left', clickCount: 1 }) });
  const click = async (x, y) => { await pointer('mousePressed', x, y); await pointer('mouseReleased', x, y); };

  await send('Emulation.setDeviceMetricsOverride', { width: 1760, height: 990, deviceScaleFactor: 1, mobile: false });
  await run(`await until(() => { q('.entrance-skip')?.click(); return !q('.entrance-overlay') && q('.room-prose'); }, 'the entrance');`);

  // The first visit offers the scenes without taking the page or the keyboard.
  assert.deepEqual(await run(`const card = q('.welcome > div').getBoundingClientRect(), page = q('.room-title').getBoundingClientRect();
    return [card.top > page.bottom, card.bottom <= innerHeight, q('.welcome').contains(document.activeElement), document.querySelectorAll('.welcome .scene-cards button').length];`), [true, true, false, 6]);
  // Its three steps share one card, so nothing jumps, and only the step in front can be used.
  const steps = await run(`const sizes = [], usable = [];
    for (const button of document.querySelectorAll('.welcome nav button')) {
      button.click(); await until(() => button.getAttribute('aria-current') === 'step', 'a step of the introduction');
      sizes.push(Math.round(q('.welcome > div').getBoundingClientRect().height)); usable.push(document.querySelectorAll('.welcome-steps > section:not([inert])').length);
    }
    const slider = q('.welcome input[type="range"]'); slider.dispatchEvent(new Event('input', { bubbles: true })); await frame();
    return { sizes, usable, stays: !q('.welcome').hasAttribute('data-leaving') };`);
  assert.deepEqual([new Set(steps.sizes).size, steps.usable, steps.stays], [1, steps.sizes.map(() => 1), true], JSON.stringify(steps));
  assert.equal(steps.sizes.length, 5);
  await run(`q('.room-prose').focus();`);
  await send('Input.insertText', { text: 'It left a little after midnight.' });
  await run(`await until(() => !q('.welcome'), 'the welcome left with the first word');`);

  const places = { autumn: [[250, 330]], valley: [[230, 715], [175, 250]], winter: [[200, 420]], night: [[1580, 640], [1480, 130]], city: [[200, 800], [1450, 480]] };
  for (const [index, name] of Object.keys(places).entries()) {
    await run(`await open(); q('.control-panel .scene-cards button:nth-child(${index + 2})').click(); await close(); await until(() => shown('${name}'), '${name}');`);
    if (name === 'autumn') await run(`Object.assign(host('autumn').scene, { leaves: [], sinceRelease: 0 });`);
    for (const [x, y] of places[name]) {
      await run(`await until(() => !host('${name}').scene.writing && answers('${name}') === 0, 'a resting ${name}');`);
      await pointer('mouseMoved', x, y);
      await click(x, y);
      await run(`await until(() => answers('${name}') > 0, '${name} answering at ${x}, ${y}');`);
    }
    // Beside a writer at work nothing new begins. What was already falling may finish.
    let before = await run(`q('.room-prose').focus(); return answers('${name}');`);
    for (let key = 0; key < 6; key++) {
      await send('Input.insertText', { text: 'a' });
      for (const [x, y] of places[name]) { await pointer('mouseMoved', x - 20 + key * 6, y); await click(x, y); }
      const now = await run(`return answers('${name}');`);
      assert.ok(now <= before, `${name} answered during writing: ${before} to ${now}`);
      before = now;
    }
  }

  // The panel is glass. Its words must stay readable over every painting, on every page, measured from real pixels.
  let least = [Infinity];
  for (const [index, name] of Object.keys(places).entries()) for (let page = 1; page <= 4; page++) {
    const { box, inks } = await run(`await open(); q('.control-panel .scene-cards button:nth-child(${index + 2})').click(); q('.atmospheres button:nth-child(${page})').click();
      await until(() => shown('${name}') && host('${name}').scene.inspect().tone === '${page === 2 ? 'parchment' : 'midnight'}', '${name} behind the panel');
      await settled(${page});
      const panel = q('.control-panel'), words = [...panel.querySelectorAll('*')].filter((e) => e.checkVisibility({ visibilityProperty: true }) && !e.closest('[data-swatch]') && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()));
      const inks = [...new Set(words.map((e) => getComputedStyle(e).color))], r = panel.getBoundingClientRect();
      for (const child of panel.children) Object.assign(child.style, { transition: 'none', opacity: 0 }); await frame(); await frame();
      return { inks, box: { x: r.x + 14, y: r.y + 14, width: r.width - 28, height: r.height - 28 } };`);
    const { data } = await send('Page.captureScreenshot', { format: 'png', clip: { ...box, scale: 1 } });
    await run(`for (const child of q('.control-panel').children) Object.assign(child.style, { transition: '', opacity: '' });`);
    const bitmap = require('electron').nativeImage.createFromBuffer(Buffer.from(data, 'base64')).toBitmap();
    const light = (rgb) => rgb.reduce((sum, value, i) => sum + [.2126, .7152, .0722][i] * (value / 255 <= .04045 ? value / 255 / 12.92 : ((value / 255 + .055) / 1.055) ** 2.4), 0);
    let dark = 1, bright = 0;
    for (let i = 0; i < bitmap.length; i += 4) { const value = light([bitmap[i + 2], bitmap[i + 1], bitmap[i]]); dark = Math.min(dark, value); bright = Math.max(bright, value); }
    for (const ink of inks) {
      const value = light(ink.match(/[0-9.]+/g).slice(0, 3).map(Number));
      const ratio = Math.min(...[dark, bright].map((back) => (Math.max(value, back) + .05) / (Math.min(value, back) + .05)));
      if (ratio < least[0]) least = [ratio, name, page, ink];
    }
  }
  console.log(`Writing panel words over glass: least contrast ${least[0].toFixed(2)} (${least.slice(1).join(', ')}).`);
  assert.ok(least[0] >= 4.5, least.join(', '));

  // Behind the words there is one plain color, on every page, whatever the scene.
  await run(`document.execCommand('selectAll'); document.execCommand('delete');`);
  for (let page = 1; page <= 4; page++) {
    await run(`await open(); q('.atmospheres button:nth-child(${page})').click(); await frame(); await close(); await until(() => shown('city'), 'the city on page ${page}'); document.activeElement.blur();
      await settled(${page});`);
    const { data } = await send('Page.captureScreenshot', { format: 'png', clip: { x: 880 - 345, y: 560, width: 690, height: 380, scale: 1 } });
    const bitmap = require('electron').nativeImage.createFromBuffer(Buffer.from(data, 'base64')).toBitmap();
    const wanted = (await run(`return getComputedStyle(q('.writing-room')).getPropertyValue('--page') || getComputedStyle(q('.writing-room')).getPropertyValue('--midnight');`)).trim();
    for (let i = 4; i < bitmap.length; i++) if (bitmap[i] !== bitmap[i % 4]) assert.fail(`The page ${wanted} changes color behind the words`);
  }
  await send('Emulation.clearDeviceMetricsOverride');
  console.log('Scenes: first visit, five pictures to choose from, eight answers to a touch, none while writing, and one plain page color behind the words on all four pages.');
}

module.exports = { verifyScenes };
