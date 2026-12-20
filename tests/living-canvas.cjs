const assert = require('node:assert/strict');
const { runInRoom, key, bodyText, checkLongDocument } = require('./writing-instrument.cjs');

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function verifyLivingCanvas(window, other) {
  const contents = window.webContents;
  const run = (source) => runInRoom(contents, `
    const host = document.querySelector('.living-canvas');
    const scene = host?.scene;
    const port = body?.closest('[data-writing-scrollport]');
    const room = body?.closest('.writing-room');
    const named = (name) => [...document.querySelectorAll('button')].find((button) => button.textContent === name);
    const until = async (check, limit = 8000) => {
      const deadline = performance.now() + limit;
      while (!check()) {
        if (performance.now() > deadline) throw new Error('Timed out: ' + check + JSON.stringify(scene?.inspect()));
        await new Promise((resolve) => setTimeout(resolve, 15));
      }
    };
    const settled = async () => { await Promise.all(host.getAnimations().map((a) => a.finished.catch(() => {}))); await frame(); };
    const falling = () => scene.inspect().leaves.some((leaf) => leaf.phase === 'falling');
    const layout = () => [title, body].map((element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      const css = getComputedStyle(element);
      return [x, y, width, height, css.fontSize, css.lineHeight, css.color];
    });
    ${source}
  `);
  const choose = (name) => run(`named('${name}').click(); await frame();`);
  const appearance = (section, control) => run(`
    document.querySelector('[data-tool="appearance"]').click(); await frame();
    document.querySelector('[data-section="${section}"]').click(); await frame();
    document.querySelector('${control}').click(); await frame();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true })); await frame();
  `);
  const viewport = async (width, height) => {
    await contents.debugger.sendCommand('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await run(`await until(() => port.clientHeight && scene.inspect().width === port.offsetWidth && scene.inspect().height === port.clientHeight); await frame();`);
  };
  const media = (name, value) => contents.debugger.sendCommand('Emulation.setEmulatedMedia', { features: value ? [{ name, value }] : [] });
  // Every painted pixel must stop before the manuscript and its breathing space.
  const protectedSpace = (label) => run(`
    await settled();
    const [still, far, near, moving] = host.querySelectorAll('canvas');
    const page = room.querySelector('.room-manuscript').getBoundingClientRect();
    const origin = host.getBoundingClientRect();
    const ratio = still.width / origin.width;
    const from = Math.ceil((page.left - origin.left - 20) * ratio);
    const to = Math.floor((page.right - origin.left + 20) * ratio);
    const pixels = still.getContext('2d').getImageData(Math.max(0, from), 0, Math.min(still.width, to) - Math.max(0, from), still.height).data;
    let painted = 0;
    let where = '';
    const across = Math.min(still.width, to) - Math.max(0, from);
    for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 1) {
      painted++;
      if (painted <= 4) where += ' ' + [(i >> 2) % across, Math.floor((i >> 2) / across), pixels[i]];
    }
    if (painted) throw new Error('${label}: ' + painted + ' painted pixels beneath the manuscript (x from its edge, y, alpha):' + where);
    if (moving.getBoundingClientRect().right > page.left - 20 && moving.width) throw new Error('${label}: leaves can reach the manuscript');
    if ([far, near].some((ridge) => ridge.width && ridge.getBoundingClientRect().left < page.right + 20)) throw new Error('${label}: mist can reach the manuscript');
    const all = still.getContext('2d').getImageData(0, 0, still.width, still.height).data;
    let total = 0;
    for (let i = 3; i < all.length; i += 4) total += all[i] > 100;
    return total;
  `);

  await run(`
    await until(() => { document.querySelector('.entrance-skip')?.click(); return document.querySelector('.room-prose') && !document.querySelector('.entrance-overlay'); });
    await document.fonts.ready;
  `);
  // The normal writing room has no artwork.
  assert.equal(await run('return host;'), null);
  await run(`document.querySelector('.room-review-trigger').click(); await frame();`);
  await choose('Living canvas');
  await appearance('atmosphere', '.atmospheres button:nth-child(2)');
  await contents.debugger.sendCommand('Emulation.setDeviceMetricsOverride', { width: 1106, height: 900, deviceScaleFactor: 1, mobile: false });
  await run('await frame();');

  if (other) {
    await { valley: verifyValley, winter: verifyWinter, night: verifyNight, city: verifyCity }[other]({ window, contents, run, choose, appearance, media });
    await contents.debugger.sendCommand('Emulation.clearDeviceMetricsOverride');
    return;
  }

  // Showing the scene moves nothing the writer reads or edits.
  const before = await run(`body.focus(); move(body, 40); window.canvasBody = body; return layout();`);
  const point = await run(`const r = named('Living').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 };`);
  for (const type of ['mousePressed', 'mouseReleased']) {
    await contents.debugger.sendCommand('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 });
  }
  await run('await until(() => scene.inspect().shown); await settled();');
  assert.deepEqual(await run('return layout();'), before);
  assert.deepEqual(await run(`return [document.activeElement === body, offset(body), host.ariaHidden, getComputedStyle(host).pointerEvents,
    host.querySelectorAll('[tabindex], button, a').length, host.contains(document.elementFromPoint(30, port.getBoundingClientRect().bottom - 60))];`),
  [true, 40, 'true', 'none', 0, false]);
  assert.ok(await protectedSpace('1106') > 20_000);

  // Atmospheres: Midnight has its own paint, and every other dark page shares it.
  await appearance('atmosphere', '.atmospheres button:nth-child(1)');
  await run(`await until(() => scene.inspect().shown && scene.inspect().tone === 'midnight');`);
  await protectedSpace('midnight');
  await appearance('atmosphere', '.atmospheres button:nth-child(3)');
  await run(`await until(() => room.dataset.atmosphere === 'forest' && scene.inspect().shown && scene.inspect().tone === 'midnight');`);
  await protectedSpace('forest');
  await appearance('atmosphere', '.atmospheres button:nth-child(2)');
  await run(`await until(() => scene.inspect().shown);`);

  // Typography moves the mist, never the landscape.
  const anchor = await run('return [scene.layout.originX, scene.layout.originY, scene.layout.unit];');
  for (const id of await run(`return [...document.querySelectorAll('[data-preset]')].map((b) => b.dataset.preset);`)) {
    await appearance('typography', `[data-preset="${id}"]`);
    await run('await frame();');
    assert.deepEqual(await run('return [scene.layout.originX, scene.layout.originY, scene.layout.unit];'), anchor, id);
    await protectedSpace(id);
  }
  await appearance('typography', '[data-preset="manuscript"]');

  // Sizes: a wide desk, a small window and a narrow one with no room for paint.
  for (const [width, height] of [[1600, 1000], [900, 800], [560, 800]]) {
    await viewport(width, height);
    const painted = await protectedSpace(String(width));
    if (width === 560) assert.equal(painted, 0);
  }
  await viewport(1106, 900);

  // The landscape belongs to the window while the manuscript scrolls.
  await run(`document.querySelectorAll('[aria-label="Sample manuscript"] button')[1].click(); await frame();`);
  await run(`
    await until(() => scene.inspect().shown);
    const at = host.getBoundingClientRect().y;
    const composed = scene.inspect().composed;
    for (let i = 0; i < 12; i++) { port.scrollTop += 160; await frame(); }
    if (!port.scrollTop || host.getBoundingClientRect().y !== at || scene.inspect().composed !== composed) throw new Error('Scrolling disturbed the scene');
  `);
  await run(`document.querySelectorAll('[aria-label="Sample manuscript"] button')[0].click(); await frame();`);

  // Sustained writing quiets the tree. A leaf returns only after thinking, and never at once.
  await run(`body.focus(); move(body, text(body).length); await frame();`);
  const original = await bodyText(contents);
  let typed = '';
  for (let start = Date.now(); Date.now() - start < 4200;) {
    const letter = 'and then the wind '[typed.length % 18];
    await key(contents, letter === ' ' ? 'a' : letter, 0, letter);
    typed += letter;
    await delay(70);
    if (typed.length === 40) await run('Object.assign(scene, { leaves: [], released: false, sinceRelease: 1000 });');
  }
  const quiet = await run('return scene.inspect();');
  assert.ok(quiet.activity < .5 && quiet.leaves.length === 0, JSON.stringify(quiet));
  assert.equal(await bodyText(contents), original + typed);
  const ember = await run(`
    const marker = room.querySelector('.live-ember');
    await Promise.all(marker.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => {})));
    await frame();
    const { focusNode, focusOffset } = getSelection();
    const range = new Range(); range.setStart(focusNode, focusOffset); range.collapse(true);
    const box = marker.getBoundingClientRect(), at = range.getBoundingClientRect();
    return [marker.hidden, Math.abs(box.x + box.width / 2 - at.x)];
  `);
  assert.ok(ember[0] === false && ember[1] < 1, JSON.stringify(ember));
  const stopped = Date.now();
  await run('await until(() => scene.inspect().leaves.length > 0, 40000);');
  const waited = (Date.now() - stopped) / 1000;
  assert.ok(waited > 5 && waited < 35, `First leaf ${waited}s after writing`);
  await key(contents, 'z', 2);
  await key(contents, 'y', 2);
  assert.equal(await bodyText(contents), original + typed);
  await run('await until(falling);');

  // Hidden: nothing advances, and nothing catches up.
  // Emulated focus would keep reporting a visible page.
  const emulateFocus = (enabled) => contents.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled });
  await emulateFocus(false);
  contents.backgroundThrottling = true;
  window.hide();
  await run('await until(() => document.hidden); await new Promise((r) => setTimeout(r, 60));');
  const hidden = await run('return scene.inspect();');
  await delay(2500);
  const later = await run('return scene.inspect();');
  assert.equal(hidden.running || later.running || later.scheduled, false);
  assert.deepEqual([later.time, later.leaves[0].y, later.quiet, later.air], [hidden.time, hidden.leaves[0].y, hidden.quiet, hidden.air]);
  window.show();
  contents.backgroundThrottling = false;
  await emulateFocus(true);
  const back = await run('await until(() => !document.hidden && scene.inspect().running); return scene.inspect();');
  assert.ok(back.leaves.length === 1 && back.leaves[0].y - hidden.leaves[0].y < 8, JSON.stringify(back.leaves));

  // Pause and Solitude hold the same leaf, then continue it.
  for (const [off, on] of [['Pause motion', 'Pause motion'], ['Solitude', 'Live']]) {
    await choose(off);
    await run('await settled();');
    const held = await run('return scene.inspect();');
    await delay(400);
    assert.equal(await run('return scene.inspect().time;'), held.time, off);
    assert.equal(held.running, false);
    if (off === 'Solitude') assert.equal(await run('return getComputedStyle(host).opacity;'), '0');
    await choose(on);
    const resumed = await run('await until(() => scene.inspect().running); return scene.inspect();');
    assert.ok(Math.abs(resumed.leaves[0].y - held.leaves[0].y) < 8, `${off} restarted the leaf`);
  }

  // Cost of one frame while a leaf falls.
  const cost = await run(`
    await until(falling);
    const tick = scene.tick;
    const work = [], gaps = [];
    let last;
    scene.tick = () => { const a = performance.now(); if (last) gaps.push(a - last); last = a; tick(); work.push(performance.now() - a); };
    await new Promise((resolve) => setTimeout(resolve, 2500));
    scene.tick = tick;
    const pick = (list, q) => list.sort((a, b) => a - b)[Math.floor(list.length * q)];
    return { frames: work.length, median: pick(work, .5), p95: pick(work, .95), gap: pick(gaps, .5), slow: pick(gaps, .95) };
  `);
  assert.ok(cost.frames > 60 && cost.p95 < 5, JSON.stringify(cost));
  console.log(`Writing canvas: first leaf ${waited.toFixed(1)} s after writing stopped, frame work median ${cost.median.toFixed(2)} ms and p95 ${cost.p95.toFixed(2)} ms, frame interval median ${cost.gap.toFixed(1)} ms and p95 ${cost.slow.toFixed(1)} ms.`);

  // Rapid changes finish in the last state asked for, with one scene and no pile of leaves.
  await run(`
    for (let i = 0; i < 45; i++) { named(['Off', 'Still', 'Living'][i % 3]).click(); if (i % 4 === 0) await frame(); }
    await settled();
    const state = scene.inspect();
    if (!state.shown || state.mode !== 'living' || state.leaves.filter((l) => l.phase !== 'fading').length > 2 || host.children.length !== 4 ||
      getComputedStyle(host).opacity !== '1') throw new Error(JSON.stringify(state));
    named('Still').click();
    await until(() => scene.inspect().leaves.length === 0);
    await until(() => !scene.inspect().running && !scene.inspect().scheduled, 12000);
  `);

  // Reduced motion keeps the painting and none of its movement.
  await choose('Living');
  await media('prefers-reduced-motion', 'reduce');
  await run(`
    await frame();
    named('Release a leaf').click();
    await frame();
    const state = scene.inspect();
    if (!state.shown || state.running || state.scheduled || host.getAnimations().length) throw new Error(JSON.stringify(state));
  `);
  await media();
  await media('forced-colors', 'active');
  await run(`await frame(); await settled(); if (getComputedStyle(host).opacity !== '0') throw new Error('Visible in forced colors');`);
  await media();

  // The same long manuscript, without and with a leaf in the air.
  await choose('Off');
  await run('await settled();');
  const without = await checkLongDocument(contents);
  await choose('Living');
  await run(`scene.sinceRelease = 99; await until(() => scene.inspect().shown); scene.leaves = []; scene.release(); await until(falling);`);
  const during = await checkLongDocument(contents);
  assert.ok(await run('return falling();'), 'The comparison needs a falling leaf');
  console.log(`Writing canvas cost at 94,600 units: median ${without.median} to ${during.median} ms, p95 ${without.p95} to ${during.p95} ms.`);
  assert.ok(during.p95 <= without.p95 + 8, JSON.stringify([without, during]));
  await contents.debugger.sendCommand('Emulation.clearDeviceMetricsOverride');
}

/** The second painting: only its water moves, and Autumn Reverie gives way completely. */
async function verifyValley({ contents, run: inRoom, choose, appearance, media }) {
  const run = (source) => inRoom(`
    const valley = document.querySelector('[data-scene="valley"]');
    const water = valley.scene;
    const ready = (tone) => until(() => water.inspect().shown && water.inspect().tone === tone);
    ${source}
  `);
  await run('body.focus(); move(body, text(body).length); await frame();');
  const without = await checkLongDocument(contents);
  await choose('Living');
  const written = await run('await until(() => scene.inspect().shown); return layout();');
  await choose('Valley of Water');
  assert.deepEqual(await run(`await ready('parchment'); return layout();`), written);
  await appearance('atmosphere', '.atmospheres button:nth-child(1)');
  await run(`await ready('midnight'); await until(() => [...host.children].every((canvas) => !canvas.width));
    if (scene.inspect().running || scene.inspect().scheduled) throw new Error('Autumn Reverie still runs');`)
    .catch(async (error) => { throw new Error(`${error.message} ${JSON.stringify(await run('return [water.inspect(), room.dataset.atmosphere];'))}`); });

  // Each side is a separate canvas, so nothing can be drawn beneath the manuscript at any size or scroll position.
  const apart = (label) => run(`
    const page = room.querySelector('.room-manuscript').getBoundingClientRect();
    for (const canvas of valley.children) {
      const box = canvas.getBoundingClientRect();
      if (canvas.width && box.right > page.left - 20 && box.left < page.right + 20) throw new Error('${label}: the valley reaches the manuscript');
    }
    return water.inspect().water;
  `);
  for (const [width, height] of [[1600, 900], [900, 700], [560, 700], [1106, 900]]) {
    await contents.debugger.sendCommand('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await run(`await until(() => water.inspect().width === port.offsetWidth && water.inspect().height === port.clientHeight);`);
    const seen = await apart(width);
    if (width >= 1106) assert.ok(seen.every(([falls, lake]) => falls === 1 && lake > 20), JSON.stringify(seen));
  }
  await run(`
    const before = [...valley.children].map((canvas) => canvas.getBoundingClientRect().top);
    port.scrollTop = 200; await frame();
    const after = [...valley.children].map((canvas) => canvas.getBoundingClientRect().top);
    if (before.join() !== after.join()) throw new Error('The valley scrolls with the words');
  `);
  await apart('scrolled');
  await run('port.scrollTop = 0; await frame();');

  // Every pixel that changes must belong to a traced waterfall or to the lake.
  const moved = await run(`
    const read = () => water.sides.map(({ canvas }) => canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data);
    // The first reading moves each canvas out of graphics memory, which rounds translucent paint differently.
    read();
    await new Promise((resolve) => setTimeout(resolve, 200));
    const first = read();
    await new Promise((resolve) => setTimeout(resolve, 900));
    const second = read();
    return water.sides.map(({ canvas, falls, lake }, side) => {
      const wet = new Uint8Array(canvas.width * canvas.height);
      const counts = { fall: 0, lake: 0, rock: 0 };
      for (const fall of falls) for (const i of fall.pixels) wet[(fall.y + Math.floor(i / fall.width)) * canvas.width + fall.x + i % fall.width] = 1;
      lake.depth.forEach((depth, i) => { if (depth) wet[(lake.y + Math.floor(i / lake.width)) * canvas.width + lake.x + i % lake.width] = 2; });
      for (let i = 0; i < wet.length; i++) {
        if ([0, 1, 2, 3].every((n) => first[side][i * 4 + n] === second[side][i * 4 + n])) continue;
        counts[['rock', 'fall', 'lake'][wet[i]]]++;
        if (!wet[i] && (counts.where ??= []).length < 6) counts.where.push([i % canvas.width, Math.floor(i / canvas.width), [...first[side].slice(i * 4, i * 4 + 4)], [...second[side].slice(i * 4, i * 4 + 4)]].join(' '));
      }
      return counts;
    });
  `);
  for (const side of moved) assert.ok(side.rock === 0 && side.fall > 50 && side.lake > 50, JSON.stringify(moved));

  // Beside a writer the water quiets but never stops. Pause, Solitude and reduced motion hold it exactly.
  await run('body.focus(); move(body, text(body).length); await frame();');
  const original = await bodyText(contents);
  const start = await run('return water.inspect();');
  let typed = '';
  for (const began = Date.now(); Date.now() - began < 4200;) {
    await key(contents, 'a', 0, 'a');
    typed += 'a';
    await delay(70);
  }
  const quiet = await run('return water.inspect();');
  assert.ok(quiet.activity < .5 && quiet.flow > start.flow + 1, JSON.stringify([start, quiet]));
  assert.equal(await bodyText(contents), original + typed);
  await run('await until(() => water.inspect().activity > .9, 12000);');
  for (const [off, on] of [['Pause motion', 'Pause motion'], ['Solitude', 'Live']]) {
    await choose(off);
    const held = await run('return water.inspect();');
    await delay(300);
    assert.deepEqual([(await run('return water.inspect().flow;')), held.running], [held.flow, false], off);
    await choose(on);
    await run(`await until(() => water.inspect().flow > ${held.flow});`);
  }
  await media('prefers-reduced-motion', 'reduce');
  assert.deepEqual(await run('await frame(); const state = water.inspect(); return [state.shown, state.running, state.scheduled];'), [true, false, false]);
  await media();

  const during = await checkLongDocument(contents);
  const cost = await run(`
    const draw = water.draw, work = [];
    water.draw = () => { const a = performance.now(); draw.call(water); work.push(performance.now() - a); };
    await new Promise((resolve) => setTimeout(resolve, 2000));
    delete water.draw;
    work.sort((a, b) => a - b);
    return { drawings: work.length, median: work[work.length >> 1], p95: work[Math.floor(work.length * .95)] };
  `);
  console.log(`Writing beside the valley: pixels moved ${JSON.stringify(moved)}, ${cost.drawings / 2} drawings a second, median ${cost.median.toFixed(1)} ms and p95 ${cost.p95.toFixed(1)} ms; at 94,600 units median ${during.median} ms and p95 ${during.p95} ms.`);
  assert.ok(cost.p95 < 8 && during.p95 <= without.p95 + 8, JSON.stringify([cost, without, during]));

  await appearance('atmosphere', '.atmospheres button:nth-child(2)');
  await run(`await ready('parchment');`);
  await apart('Parchment');
  await choose('Autumn Reverie');
  await run(`await until(() => scene.inspect().shown); await until(() => [...valley.children].every((canvas) => !canvas.width));`);
}

/** The third painting: snow falls beside the words, and the painted wood stays still. */
async function verifyWinter({ window, contents, run: inRoom, choose, appearance, media }) {
  const run = (source) => inRoom(`
    const wood = document.querySelector('[data-scene="winter"]');
    const snow = wood.scene;
    const ready = (tone) => until(() => snow.inspect().shown && snow.inspect().tone === tone);
    const read = (key) => snow.sides.map((side) => side[key].width ? side[key].getContext('2d').getImageData(0, 0, side[key].width, side[key].height).data : []);
    const flecks = () => read('snow').map((data) => { let n = 0; for (let i = 3; i < data.length; i += 4) n += data[i] > 8; return n; });
    ${source}
  `);
  await run('body.focus(); move(body, text(body).length); await frame();');
  const without = await checkLongDocument(contents);
  await choose('Living');
  const written = await run('await until(() => scene.inspect().shown); return layout();');
  await choose('Silent Winter');
  assert.deepEqual(await run(`await ready('parchment'); return layout();`), written);
  await appearance('atmosphere', '.atmospheres button:nth-child(1)');
  await run(`await ready('midnight'); await until(() => [...host.children].every((canvas) => !canvas.width));`);

  // Each side has its own canvases, so no flake can cross the manuscript at any size or scroll position.
  const apart = (label) => run(`
    const page = room.querySelector('.room-manuscript').getBoundingClientRect();
    for (const canvas of wood.children) {
      const box = canvas.getBoundingClientRect();
      if (canvas.width && box.right > page.left - 20 && box.left < page.right + 20) throw new Error('${label}: the winter reaches the manuscript');
    }
    return snow.inspect().flakes;
  `);
  for (const [width, height] of [[1600, 900], [900, 700], [560, 700], [1106, 900]]) {
    await contents.debugger.sendCommand('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await run(`await until(() => snow.inspect().width === port.offsetWidth && snow.inspect().height === port.clientHeight);`);
    const falling = await apart(width);
    if (width >= 1106) assert.ok(falling.every(([far, middle, near]) => far > middle && middle > near && near > 0 && far + middle + near < 400), JSON.stringify(falling));
  }
  await run(`
    const before = [...wood.children].map((canvas) => canvas.getBoundingClientRect().top).join();
    port.scrollTop = 200; await frame();
    if ([...wood.children].map((canvas) => canvas.getBoundingClientRect().top).join() !== before) throw new Error('The winter scrolls with the words');
  `);
  await apart('scrolled');
  await run('port.scrollTop = 0; await frame();');

  // The painting stays exactly as it is. Only the snow in front of it changes.
  const moved = await run(`
    await until(() => snow.inspect().snowing === 1);
    read('canvas'); await frame();
    const paint = read('canvas'), first = read('snow');
    await new Promise((resolve) => setTimeout(resolve, 900));
    const later = read('canvas'), second = read('snow');
    const changes = (a, b) => a.map((data, side) => { let n = 0; for (let i = 3; i < data.length; i += 4) n += data[i] !== b[side][i] || data[i - 1] !== b[side][i - 1]; return n; });
    return { wood: changes(paint, later), snow: changes(first, second) };
  `);
  assert.deepEqual(moved.wood, [0, 0]);
  assert.ok(moved.snow.every((count) => count > 100), JSON.stringify(moved));

  // Beside a writer the snow quiets but keeps falling.
  await run('body.focus(); move(body, text(body).length); await frame();');
  const original = await bodyText(contents);
  const start = await run('return snow.inspect();');
  let typed = '';
  for (const began = Date.now(); Date.now() - began < 4200;) {
    await key(contents, 'a', 0, 'a');
    typed += 'a';
    await delay(70);
  }
  const quiet = await run('return snow.inspect();');
  assert.ok(quiet.activity < .5 && quiet.time > start.time + 2, JSON.stringify([start, quiet]));
  assert.equal(await bodyText(contents), original + typed);

  // Pause, Solitude and a hidden window hold every flake where it is.
  const where = 'return [snow.inspect().time, snow.sides[0].flakes[0].slice(0, 5).map((flake) => [flake.x, flake.fallen])];';
  const holds = async (label) => {
    const held = await run(where);
    await delay(300);
    assert.deepEqual(await run(where), held, label);
    assert.equal(await run('return snow.inspect().running || snow.inspect().scheduled;'), false, label);
    return held[0];
  };
  for (const [off, on] of [['Pause motion', 'Pause motion'], ['Solitude', 'Live']]) {
    await choose(off);
    const at = await holds(off);
    await choose(on);
    await run(`await until(() => snow.inspect().time > ${at});`);
  }
  const emulateFocus = (enabled) => contents.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled });
  await emulateFocus(false);
  contents.backgroundThrottling = true;
  window.hide();
  await run('await until(() => document.hidden);');
  const asleep = await holds('hidden');
  window.show();
  contents.backgroundThrottling = false;
  await emulateFocus(true);
  const awake = await run(`await until(() => snow.inspect().time > ${asleep}); return snow.inspect().time;`);
  assert.ok(awake - asleep < 1, 'Snow hurried to make up hidden time');

  // Reduced motion and Still show the wood without flakes hanging in the air.
  await media('prefers-reduced-motion', 'reduce');
  assert.deepEqual(await run('await frame(); const state = snow.inspect(); return [state.shown, state.running, state.scheduled, flecks()];'), [true, false, false, [0, 0]]);
  await media();
  await run('await until(() => snow.inspect().snowing === 1);');
  await choose('Still');
  assert.deepEqual(await run('await until(() => snow.inspect().snowing === 0 && !snow.inspect().running && !snow.inspect().scheduled); return [snow.inspect().shown, flecks()];'), [true, [0, 0]]);
  await choose('Living');
  await run('await until(() => snow.inspect().snowing === 1);');

  const during = await checkLongDocument(contents);
  const cost = await run(`
    const draw = snow.draw, work = [];
    snow.draw = () => { const a = performance.now(); draw.call(snow); work.push(performance.now() - a); };
    await new Promise((resolve) => setTimeout(resolve, 2000));
    delete snow.draw;
    work.sort((a, b) => a - b);
    return { drawings: work.length, median: work[work.length >> 1], p95: work[Math.floor(work.length * .95)] };
  `);
  console.log(`Writing beside the snow: pixels moved ${JSON.stringify(moved)}, ${cost.drawings / 2} drawings a second, median ${cost.median.toFixed(1)} ms and p95 ${cost.p95.toFixed(1)} ms; at 94,600 units median ${without.median} to ${during.median} ms and p95 ${without.p95} to ${during.p95} ms.`);
  assert.ok(cost.p95 < 8 && during.p95 <= without.p95 + 8, JSON.stringify([cost, without, during]));
  await choose('Autumn Reverie');
  await run(`await until(() => scene.inspect().shown); await until(() => [...wood.children].every((canvas) => !canvas.width));`);
}

/** Two places with real depth. Their landscape stands in four sheets that are never redrawn. Weather and light move between them. */
const nightPlace = { id: 'night', title: 'Eternal Night', marks: { spruce: [60, 560, 26], roof: [1600, 650, 12], bank: [1690, 770, 14] } };
const verifyCity = (tools) => verifyNight(tools, { id: 'city', title: 'The Forgotten City', marks: { quay: [1640, 850, 22], boat: [160, 835, 8], dome: [80, 330, 14] } });

async function verifyNight({ window, contents, run: inRoom, choose, appearance, media }, { id, title, marks } = nightPlace) {
  const run = (source) => inRoom(`
    const lake = document.querySelector('[data-scene="${id}"]');
    const night = lake.scene;
    const ready = (tone) => until(() => night.inspect().shown && night.inspect().tone === tone);
    const pixels = (canvas) => canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    const read = () => night.sides.map(({ canvas }) => pixels(canvas));
    ${source}
  `);
  await run('body.focus(); move(body, text(body).length); await frame();');
  const without = await checkLongDocument(contents);
  await choose('Living');
  const written = await run('await until(() => scene.inspect().shown); return layout();');
  await choose(title);
  assert.deepEqual(await run(`await ready('parchment'); return layout();`), written);
  await appearance('atmosphere', '.atmospheres button:nth-child(1)');
  await run(`await ready('midnight'); await until(() => [...host.children].every((canvas) => !canvas.width));`);

  // Each side has its own canvases, so nothing is drawn beneath the manuscript at any size or scroll position.
  const apart = (label) => run(`
    const page = room.querySelector('.room-manuscript').getBoundingClientRect();
    for (const canvas of lake.children) {
      const box = canvas.getBoundingClientRect();
      if (canvas.width && box.right > page.left - 20 && box.left < page.right + 20) throw new Error('${label}: the night reaches the manuscript');
    }
    // Where the margin meets the page nothing is left of the scene, so the page keeps one color.
    night.sides.forEach(({ canvas, index }) => {
      if (!canvas.width) return;
      const edge = canvas.getContext('2d').getImageData(index ? 0 : canvas.width - 1, 0, 1, canvas.height).data;
      for (let i = 3; i < edge.length; i += 4) if (edge[i]) throw new Error('${label}: the scene does not fade out beside the page');
    });
  `);
  for (const [width, height] of [[1600, 900], [900, 700], [560, 700], [1106, 900]]) {
    await contents.debugger.sendCommand('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await run(`await until(() => night.inspect().width === port.offsetWidth && night.inspect().height === port.clientHeight);`);
    await apart(width);
  }
  await run(`
    const tops = () => [...lake.children].map((canvas) => canvas.getBoundingClientRect().top).join();
    const before = tops();
    port.scrollTop = 200; await frame();
    if (tops() !== before) throw new Error('The night scrolls with the words');
  `);
  await apart('scrolled');
  await run('port.scrollTop = 0; await frame();');

  // The landscape is never redrawn and never shifts by itself. Only what lives between its sheets moves.
  const resize = (width, height) => contents.debugger.sendCommand('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await resize(1600, 900);
  await contents.debugger.sendCommand('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 800, y: 600 });
  const moved = await run(`
    await until(() => night.inspect().width === port.offsetWidth && night.inspect().height === port.clientHeight && night.inspect().living === 1);
    if (night.lanterns) night.lanterns = [[], []]; // They float in front of the stones, which are what is measured here
    const marks = ${JSON.stringify(marks)};
    const { unit, originY, ratio } = night.layout;
    const sheets = () => night.sides.map((side) => side.sheets.map((sheet) => pixels(sheet).reduce((sum, value, i) => (sum * 31 + value * (i % 7 + 1)) | 0, 7)));
    sheets(); read(); await new Promise((resolve) => setTimeout(resolve, 200)); // The first reading settles how translucent paint is rounded
    const before = sheets(), first = read(), steady = {};
    for (let sample = 0; sample < 5; sample++) {
      await new Promise((resolve) => setTimeout(resolve, 450));
      read().forEach((data, n) => {
        const { start, canvas } = night.sides[n];
        for (const [name, [x, y, reach]] of Object.entries(marks)) {
          const [cx, cy] = [(x - start) * unit * ratio, (originY + y * unit) * ratio].map(Math.round);
          if (cx < reach || cx >= canvas.width - reach || cy < reach || cy >= canvas.height - reach) continue;
          let other = 0, all = 0;
          for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
            const i = ((cy + dy) * canvas.width + cx + dx) * 4;
            all++;
            if (Math.max(...[0, 1, 2].map((of) => Math.abs(data[i + of] - first[n][i + of]))) > 26) other++;
          }
          (steady[name] ??= []).push(other / all);
        }
      });
    }
    const last = read();
    return {
      redrawn: JSON.stringify(before) !== JSON.stringify(sheets()), look: night.inspect().look, marks: steady,
      alive: first.map((data, n) => { let count = 0; for (let i = 0; i < data.length; i += 4) count += [0, 1, 2, 3].some((of) => data[i + of] !== last[n][i + of]); return count; }),
    };
  `);
  assert.deepEqual([moved.redrawn, Math.abs(moved.look.x) < .002], [false, true], JSON.stringify(moved));
  assert.deepEqual(Object.keys(moved.marks).sort(), Object.keys(marks).sort());
  // A lantern or a glint may pass in front of a landmark. It is still there in most of the samples.
  for (const [name, changes] of Object.entries(moved.marks)) assert.ok(changes.sort((a, b) => a - b)[2] < .04, `${name} moved: ${changes}`);
  assert.ok(moved.alive.every((count) => count > 400), JSON.stringify(moved));

  // A hand over the margin turns the view a little, and the writer's first words let it rest again.
  await contents.debugger.sendCommand('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1560, y: 500 });
  const turned = await run('await until(() => Math.abs(night.inspect().look.x) > .2); return night.inspect().look;');
  assert.ok(Math.abs(turned.x) <= 1 && Math.abs(turned.y) <= 1, JSON.stringify(turned));
  await contents.debugger.sendCommand('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 800, y: 600 });
  await run('await until(() => Math.abs(night.inspect().look.x) < .02);');
  await resize(1106, 900);
  await run(`await until(() => night.inspect().width === port.offsetWidth);`);

  // Beside a writer the night quiets but never stops.
  await run('body.focus(); move(body, text(body).length); await frame();');
  const original = await bodyText(contents);
  const start = await run('return night.inspect();');
  let typed = '';
  for (const began = Date.now(); Date.now() - began < 4200;) {
    await key(contents, 'a', 0, 'a');
    typed += 'a';
    await delay(70);
  }
  const quiet = await run('return night.inspect();');
  assert.ok(quiet.activity < .5 && quiet.time > start.time + 1, JSON.stringify([start, quiet]));
  assert.equal(await bodyText(contents), original + typed);

  // Pause, Solitude and a hidden window hold it exactly, and nothing catches up afterwards.
  const holds = async (label) => {
    const held = await run('return night.inspect();');
    await delay(300);
    const later = await run('return night.inspect();');
    assert.deepEqual([later.time, later.running, later.scheduled], [held.time, false, false], label);
    return held.time;
  };
  for (const [off, on] of [['Pause motion', 'Pause motion'], ['Solitude', 'Live']]) {
    await choose(off);
    const at = await holds(off);
    await choose(on);
    await run(`await until(() => night.inspect().time > ${at});`);
  }
  const emulateFocus = (enabled) => contents.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled });
  await emulateFocus(false);
  contents.backgroundThrottling = true;
  window.hide();
  await run('await until(() => document.hidden);');
  const asleep = await holds('hidden');
  window.show();
  contents.backgroundThrottling = false;
  await emulateFocus(true);
  assert.ok(await run(`await until(() => night.inspect().time > ${asleep}); return night.inspect().time;`) - asleep < 1, 'The night hurried to make up hidden time');
  await media('prefers-reduced-motion', 'reduce');
  assert.deepEqual(await run('await frame(); const state = night.inspect(); return [state.shown, state.running, state.scheduled];'), [true, false, false]);
  await media();
  await choose('Still');
  assert.deepEqual(await run('await until(() => !night.inspect().running && !night.inspect().scheduled); return night.inspect().shown;'), true);
  await choose('Living');

  const during = await checkLongDocument(contents);
  const cost = await run(`
    const draw = night.draw, work = [];
    night.draw = () => { const a = performance.now(); draw.call(night); work.push(performance.now() - a); };
    await new Promise((resolve) => setTimeout(resolve, 2000));
    delete night.draw;
    work.sort((a, b) => a - b);
    return { drawings: work.length, median: work[work.length >> 1], p95: work[Math.floor(work.length * .95)] };
  `);
  console.log(`Writing beside ${title}: pixels moved ${JSON.stringify(moved)}, ${cost.drawings / 2} drawings a second, median ${cost.median.toFixed(1)} ms and p95 ${cost.p95.toFixed(1)} ms; at 94,600 units median ${without.median} to ${during.median} ms and p95 ${without.p95} to ${during.p95} ms.`);
  assert.ok(cost.p95 < 8 && during.p95 <= without.p95 + 8, JSON.stringify([cost, without, during]));
  await choose('Autumn Reverie');
  await run(`await until(() => scene.inspect().shown); await until(() => [...lake.children].every((canvas) => !canvas.width));`);
}

module.exports = { verifyLivingCanvas };
