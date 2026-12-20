const assert = require('node:assert/strict');
const { mkdir, writeFile } = require('node:fs/promises');
const { join } = require('node:path');
const { runInRoom, replace, key, bodyText } = require('./writing-instrument.cjs');
const { passage } = require('./typography.cjs');

const names = ['midnight', 'parchment', 'forest', 'sepia'];
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function verifyAtmospheres(contents) {
  const dir = process.env.POLARIS_CAPTURE_PREFIX === 'atmosphere-' && process.env.POLARIS_CAPTURE_DIR;
  const run = steps => runInRoom(contents, `
    const room = body.closest('.writing-room');
    const port = room.closest('[data-writing-scrollport]');
    const root = room.closest('main');
    const appearance = room.querySelector('[aria-label="Appearance"]');
    const click = async el => { el.click(); await frame(); };
    const open = async () => { if (appearance.ariaExpanded !== 'true') await click(appearance); };
    const close = async () => { if (appearance.ariaExpanded === 'true') await click(appearance); };
    const section = name => click(room.querySelector('[data-section="' + name + '"]'));
    const set = async id => {
      await open();
      await section('atmosphere');
      await click(room.querySelector('[data-swatch="' + id + '"]').parentElement);
    };
    const finish = async () => {
      await Promise.all(root.getAnimations({subtree:true}).map(a => a.finished.catch(() => {})));
      await frame();
    };
    const position = () => {
      const sel = getSelection(), r = new Range();
      r.setStart(sel.focusNode, sel.focusOffset);
      r.collapse(true);
      const rect = r.getBoundingClientRect();
      return [offset(body), sel.toString(), sel.anchorOffset > sel.focusOffset, rect.x, rect.y, port.scrollTop,
        body === window.survivingEditor, body === document.activeElement];
    };
    ${steps}
  `);
  const size = (width, height) => contents.debugger.sendCommand('Emulation.setDeviceMetricsOverride',
    { width, height, deviceScaleFactor: 1, mobile: false });
  const media = value => contents.debugger.sendCommand('Emulation.setEmulatedMedia',
    { features: value ? [{ name: 'prefers-reduced-motion', value }] : [] });
  async function shot(name) {
    if (!dir) return;
    await run('await finish();');
    await writeFile(join(dir, name + '.png'), (await contents.capturePage()).toPNG());
  }
  try {
    await size(1280, 860);
    await media('reduce');
    await run('await click(document.querySelector(".writing-review-tools .replay-button"));');
    for (const id of names) {
      const result = await run(`
        await set('${id}'); await close();
        const ember = room.querySelector('.room-ember');
        const rect = ember.getBoundingClientRect();
        return [rect.width, rect.height, getComputedStyle(ember).visibility, root.getAnimations().length];
      `);
      assert.deepEqual(result, [5, 5, 'visible', 0]);
      await shot('ember-' + id);
    }
    await run('await click(room.querySelector(".room-star"));');
    await shot('review-sepia');
    await run(`await click(document.querySelectorAll('[aria-label="Sample manuscript"] button')[1]);`);
    assert.equal(await run('return room.dataset.atmosphere;'), 'midnight');
    await run(`await click(document.querySelector('[aria-label="Sample manuscript"] button'));`);
    assert.equal(await run('return room.dataset.atmosphere;'), 'sepia');
    await run('await click(document.querySelector(".writing-review nav button:last-child"));');
    assert.equal(await run('return room.dataset.atmosphere;'), 'midnight');

    const long = await bodyText(contents);
    const before = await run(`
      window.survivingEditor = body;
      body.focus();
      move(body, Math.floor(text(body).length / 2));
      const s = getSelection();
      s.setBaseAndExtent(s.focusNode, s.focusOffset + 8, s.focusNode, s.focusOffset);
      port.scrollTop += position()[4] - 405;
      await frame();
      return position();
    `);
    assert.ok(before[5] > 0 && before[1].length === 8 && before[2]);
    await media();
    const after = await run(`
      await set('parchment');
      const palette = root.getAnimations().map(a => [a.transitionProperty, a.effect.getTiming().duration]);
      for(const id of ['forest','sepia','midnight','forest','parchment']) await set(id);
      await close(); await finish();
      return [position(), palette, getComputedStyle(room).backgroundColor];
    `);
    assert.deepEqual(after, [before, [['--ambient-trace', 360]], 'rgb(234, 227, 212)']);
    assert.equal(await bodyText(contents), long);
    await contents.insertText('Café — ضوء');
    const changed = await bodyText(contents);
    assert.ok(changed.includes('Café — ضوء'));
    await run("await set('forest'); await close(); await finish(); delete window.survivingEditor;");
    await key(contents, 'z', 2);
    assert.equal(await bodyText(contents), long);
    await key(contents, 'y', 2);
    assert.equal(await bodyText(contents), changed);

    const contrast = await run(`
      const stops = ${JSON.stringify(names)};
      const luminance = color => {
        const channels = color.match(/[0-9.]+/g).slice(0,3).map(Number).map(value => value/255);
        return channels.reduce((sum,value,i) => sum + [0.2126,0.7152,0.0722][i] *
          (value <= .04045 ? value/12.92 : ((value+.055)/1.055)**2.4),0);
      };
      const ratio = (foreground,background) => {
        const a=luminance(foreground), b=luminance(background);
        return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
      };
      // The panel is glass, so its color is what it makes of the page beneath it.
      const pane = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      const through = (glass, beneath) => {
        for (const color of [beneath, glass]) { pane.fillStyle = color; pane.fillRect(0, 0, 1, 1); }
        return 'rgb(' + [...pane.getImageData(0, 0, 1, 1).data].slice(0, 3).join() + ')';
      };
      let minimum = [Infinity,Infinity,Infinity], samples=0;
      for (const from of stops) for (const to of stops) {
        if (from === to) continue;
        await set(from);
        const next = room.querySelector('[data-swatch="' + to + '"]').parentElement;
        next.click();
        const end = performance.now() + 370;
        do {
          await new Promise(requestAnimationFrame);
          const surface = getComputedStyle(room).backgroundColor;
          const panel = room.querySelector('.control-panel');
          const label = room.querySelector('.appearance-tab[aria-selected="false"]');
          const ratios = [
            ratio(getComputedStyle(body).color,surface),
            ratio(getComputedStyle(title).color,surface),
            ratio(getComputedStyle(label).color,through(getComputedStyle(panel).backgroundColor,surface)),
          ];
          minimum = minimum.map((value,i)=>Math.min(value,ratios[i]));
          samples++;
        } while (performance.now() < end);
      }
      await close();
      return [samples,minimum];
    `);
    assert.ok(contrast[0] >= 12 && contrast[1].every(ratio => ratio >= 4.5), JSON.stringify(contrast));
    console.log('Writing contrast: '+contrast[0]+' samples across 12 changes, minimum ratios for prose, title and inactive labels '+
      contrast[1].map(value=>value.toFixed(2)).join(', ')+'.');

    await media('reduce');
    await replace(contents, 'title', 'The hour we remember');
    await replace(contents, 'body', passage);
    await run(`move(body,0); port.scrollTop = 0; await open(); await section('typography');
      await click(room.querySelector('[aria-label="Reset text size"]')); await close();
      while (room.hasAttribute('data-writing')) await new Promise(r => setTimeout(r, 100));`);
    for (const preset of ['manuscript','philosopher','novelist','letter']) {
      await run(`await open(); await section('typography'); await click(room.querySelector('[data-preset="${preset}"]')); await close();`);
      let bounds;
      for (const name of names) {
        const metrics = await run(`
          await set('${name}'); await close(); body.blur(); await frame();
          const rect = body.getBoundingClientRect();
          return [room.dataset.typography, room.dataset.atmosphere, text(body), getComputedStyle(room).backgroundColor,
            getComputedStyle(body).color, rect.x, rect.y, rect.width, rect.height];
        `);
        assert.deepEqual(metrics.slice(0,3), [preset,name,passage]);
        bounds ??= metrics.slice(5);
        assert.deepEqual(metrics.slice(5), bounds);
        if (preset === 'philosopher') console.log('Writing colors', name, ...metrics.slice(3,5));
        await shot(preset + '-' + name);
      }
    }
    await size(360, 540);
    const fits = await run(`
      await set('parchment'); await finish();
      const panel = room.querySelector('.control-panel');
      const rect = panel.getBoundingClientRect();
      return rect.left >= 0 && rect.bottom <= innerHeight && panel.scrollWidth <= panel.clientWidth;
    `);
    assert.ok(fits);
    await shot('narrow-panel');
    await size(1380, 860);
    await run(`await set('midnight'); await section('typography'); await click(room.querySelector('[data-preset="philosopher"]')); await finish();`);
    await media();
    if (dir) {
      const frames = join(dir, 'switch-' + Date.now());
      await mkdir(frames, { recursive:true });
      const started = Date.now();
      const writes = [];
      const record = (_, method, frame) => {
        if (method !== 'Page.screencastFrame') return;
        const { sessionId, data } = frame;
        writes.push(contents.debugger.sendCommand('Page.screencastFrameAck', { sessionId }));
        writes.push(writeFile(join(frames, (Date.now()-started) + '.png'), Buffer.from(data, 'base64')));
      };
      contents.debugger.on('message', record);
      try {
        await contents.debugger.sendCommand('Page.startScreencast', {format:'png', maxWidth:1000, maxHeight:700});
        for (const name of [...names, 'midnight']) {
          await run(`await set('${name}');`);
          await delay(1100);
        }
      } finally {
        await contents.debugger.sendCommand('Page.stopScreencast');
        contents.debugger.off('message', record);
        await Promise.all(writes);
      }
    }
    await run('await close(); await click(room.querySelector(".room-star"));');
    console.log('Writing atmospheres: all 16 layouts, rapid switching, selection, scroll, undo/redo, per-draft state and reduced motion passed.');
  } finally {
    await media();
    await contents.debugger.sendCommand('Emulation.clearDeviceMetricsOverride');
  }
}

module.exports = { verifyAtmospheres };
