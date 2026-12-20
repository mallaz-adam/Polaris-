const assert = require('node:assert/strict');
const { writeFile } = require('node:fs/promises');
const { join } = require('node:path');
const { app, screen } = require('electron');
const { verifyInstrument } = require('./writing-instrument.cjs');
const { verifyLivingInterface } = require('./living-interface.cjs');
const { verifyTypography } = require('./typography.cjs');

app.setPath('userData', process.argv[2]);
app.setPath('sessionData', process.argv[2]);
// The long canvas checks run beyond the edge of the display, where Windows would otherwise stop drawing them.
// The other checks measure exact window geometry, which needs a real display.
const offstage = ['--canvas-check', '--valley-check', '--winter-check', '--night-check', '--city-check', '--flow-check', '--carriage-check', '--scenes-check', '--first-start-check'].some((flag) => process.argv.includes(flag));
if (offstage) app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');

function fail(error) {
  console.error(error);
  app.exit(1);
}

app.once('browser-window-created', (_event, window) => {
  const contents = window.webContents;
  // A covered Windows window can stop receiving frames, including the
  // frame callbacks that check our renderer-side deadlines.
  contents.backgroundThrottling = false;
  window.setAlwaysOnTop(true);
  // Someone may be using this computer. Their clicks must not reach the test.
  window.setIgnoreMouseEvents(true);
  if (offstage) {
    const display = screen.getPrimaryDisplay().bounds;
    window.setPosition(display.x + display.width + 60, display.y + 40);
  }
  const focusHistory = [];
  for (const event of ['focus', 'blur', 'hide', 'show']) {
    window.on(event, () => focusHistory.push([event, Math.round(process.uptime() * 1000)]));
  }
  contents.once('preload-error', (_event, _path, error) => fail(error));
  contents.once('render-process-gone', (_event, details) => fail(details));
  window.once('show', () => {
    void runSession().catch(fail);
  });

  async function runSession() {
    const watchdog = setTimeout(() => {
      if (contents.debugger.isAttached()) contents.debugger.detach();
      window.destroy();
      fail(new Error('Electron fixture stalled. Native focus events (ms) ' + JSON.stringify(focusHistory)));
    }, process.argv.includes('--scenes-check') ? 120_000 : 75_000); // Every scene on every page takes about a minute by itself
    try {
      window.focus();
      contents.debugger.attach('1.3');
      await contents.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true });
      console.log('Window shown');
      await verifyWindow(window);
      console.log('Polaris desktop smoke check passed');
    } catch (error) {
      console.error('Native focus events (ms)', focusHistory);
      throw error;
    } finally {
      clearTimeout(watchdog);
      if (contents.debugger.isAttached()) contents.debugger.detach();
      window.destroy();
    }
    app.quit();
  }
});

async function verifyWindow(window) {
  const contents = window.webContents;
  const preferences = contents.getLastWebPreferences();
  assert.equal(preferences.sandbox, true);
  assert.equal(preferences.contextIsolation, true);
  assert.equal(preferences.nodeIntegration, false);
  assert.equal(preferences.webSecurity, true);
  const everyday = ['--scenes-check', '--first-start-check'].some((flag) => process.argv.includes(flag)); // Polaris as a writer opens it
  assert.equal(contents.getURL(), `polaris://app/index.html${everyday ? '' : '#writing-review'}`);
  assert.equal(await contents.executeJavaScript(`
    (() => {
      const previous = localStorage.getItem('polaris-test-session');
      localStorage.setItem('polaris-test-session', 'active');
      return previous;
    })()
  `), null, 'A desktop fixture must start with fresh profile storage');

  if (process.argv.includes('--literary-check')) {
    return require('./literary-room.cjs').verifyLiteraryRoom(window);
  }
  if (process.argv.includes('--scenes-check')) return require('./scenes.cjs').verifyScenes(window);
  if (process.argv.includes('--first-start-check')) return require('./first-start.cjs').verifyFirstStart(window);
  if (process.argv.includes('--carriage-check')) return require('./carriage.cjs').verifyCarriage(window);
  if (process.argv.includes('--flow-check')) return require('./typewriter-flow.cjs').verifyFlow(window);
  if (offstage) {
    return require('./living-canvas.cjs').verifyLivingCanvas(window, ['valley', 'winter', 'night', 'city'].find((scene) => process.argv.includes(`--${scene}-check`)));
  }
  if (process.argv.includes('--ember-check')) {
    await require('./ember.cjs').verifyEmber(window);
    return require('./writing-sound.cjs').verifyWritingSound(window);
  }
  await verifyOpening(window);

  const renderer = await contents.executeJavaScript(`({
    heading: document.querySelector('#root h1')?.textContent,
    requireType: typeof globalThis.require,
    processType: typeof globalThis.process,
    secureContext: globalThis.isSecureContext,
  })`);

  assert.deepEqual(renderer, {
    heading: 'Identity studio',
    requireType: 'undefined',
    processType: 'undefined',
    secureContext: true,
  });

  const fonts = await contents.executeJavaScript(`Promise.all(
    ['500 22px "EB Garamond"', '400 22px "Cormorant Garamond"', '600 22px "Libre Baskerville"']
      .map(async (font) => (await document.fonts.load(font, 'POLARIS'))[0]?.status)
  )`);
  assert.deepEqual(fonts, ['loaded', 'loaded', 'loaded']);

  const previews = [
    { concept: 'The Engraving', asset: 'engraving', treatment: 'classical' },
    { concept: 'The Silent Star', asset: 'silent-star', treatment: 'celestial' },
    { concept: 'The Astronomer', asset: 'astronomer', treatment: 'literary' },
  ];

  await verifyRefinements(contents);
  await contents.executeJavaScript("document.querySelector('.refinement-switch button:last-child').click()");

  for (const { concept, asset, treatment } of previews) {
    assert.equal(await contents.executeJavaScript(`
      document.querySelector('.concept-option:has([data-concept="${asset}"])').click();
      document.querySelector('.type-option:has([data-treatment="${treatment}"])').click();
      true
    `), true);

    const artwork = await contents.executeJavaScript(`(async () => {
      const symbols = [...document.querySelectorAll('.specimen .north-star')];
      const masks = symbols.map((node) => getComputedStyle(node).maskImage);
      for (const mask of masks) {
        const file = mask.match(/^url\\("(.*)"\\)$/)?.[1];
        const image = new Image();
        image.src = file;
        await image.decode();
      }
      return {
        title: document.querySelector('#concept-title').textContent,
        selection: document.querySelector('.artwork .wordmark').dataset.treatment,
        sizes: symbols.map((node) => node.getBoundingClientRect().width),
        masks,
      };
    })()`);
    assert.equal(artwork.title, concept);
    assert.equal(artwork.selection, treatment);
    assert.ok(artwork.sizes[0] >= 196);
    assert.deepEqual(artwork.sizes.slice(1), [24, 32]);
    assert.match(artwork.masks[0], new RegExp(`/assets/${asset}-[\\w-]+\\.svg`));
    assert.match(artwork.masks[1], new RegExp(`/assets/${asset}-small-[\\w-]+\\.svg`));
    await capture(contents, asset);
  }

  const paper = await contents.executeJavaScript(`(async () => {
    document.querySelector('.surface-switch button:last-child').click();
    await new Promise(requestAnimationFrame);
    const specimen = document.querySelector('.specimen');
    return [specimen.dataset.surface, getComputedStyle(specimen).getPropertyValue('--specimen-background').trim()];
  })()`);
  assert.deepEqual(paper, ['paper', '#eee8da']);
  await capture(contents, 'astronomer-paper');

  for (const [mode, hasSymbol, hasWordmark] of [[1, false, true], [0, true, false]]) {
    const layers = await contents.executeJavaScript(`(async () => {
      document.querySelectorAll('.composition-switch button')[${mode + 1}].click();
      await new Promise(requestAnimationFrame);
      return [
        Boolean(document.querySelector('.artwork .north-star')),
        Boolean(document.querySelector('.artwork .wordmark')),
      ];
    })()`);
    assert.deepEqual(layers, [hasSymbol, hasWordmark]);
  }

  await contents.executeJavaScript("document.querySelector('.composition-switch button').click()");
  window.setContentSize(540, 780);
  const fits = await contents.executeJavaScript(`(async () => {
    await new Promise(requestAnimationFrame);
    return innerWidth <= 540 &&
      document.documentElement.scrollWidth <= innerWidth &&
      getComputedStyle(document.querySelector('.studio')).gridTemplateAreas.startsWith('"concepts"');
  })()`);
  assert.equal(fits, true);
  await capture(contents, 'studio-narrow');

  const narrowRefinement = await contents.executeJavaScript(`(async () => {
    document.querySelector('.concept-option:has([data-concept="engraving"])').click();
    await new Promise(requestAnimationFrame);
    document.querySelectorAll('.refinement-switch button')[1].click();
    await new Promise(requestAnimationFrame);
    return {
      fits: document.documentElement.scrollWidth <= innerWidth,
      title: document.querySelector('#concept-title').textContent,
      sizes: [...document.querySelectorAll('.scale-sample .north-star')]
        .map((symbol) => symbol.getBoundingClientRect().width),
    };
  })()`);
  assert.deepEqual(narrowRefinement, {
    fits: true,
    title: 'Celestial refined',
    sizes: [48, 24, 32],
  });
  await capture(contents, 'celestial-narrow');
}

function openingCheck(contents, steps) {
  return contents.executeJavaScript(`(async () => {
    const overlay = () => document.querySelector('.entrance-overlay');
    const cameraAnimation = () => overlay()?.querySelector('.engraving-camera').getAnimations()[0];
    const replay = () => document.querySelector('.replay-button').click();
    const escape = () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    async function until(condition) {
      const deadline = performance.now() + 6000;
      while (!condition()) {
        if (performance.now() > deadline) throw new Error('Opening did not reach the expected state');
        await new Promise(requestAnimationFrame);
      }
    }
    ${steps}
  })()`);
}

function roomCheck(contents, steps) {
  return contents.executeJavaScript(`(async () => {
    const choose = (group, index) => document.querySelectorAll('[aria-label="' + group + '"] button')[index].click();
    const settle = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const title = () => document.querySelector('.room-title');
    const body = () => document.querySelector('.room-prose');
    ${steps}
  })()`);
}

async function verifyWritingRoom(window) {
  const contents = window.webContents;
  await verifyRoomPointer(contents);
  const controls = await roomCheck(contents, `
    const tools = [...document.querySelectorAll('.room-tools > button')];
    const states = [];
    for (const button of tools) {
      button.click();
      await settle();
      const note = document.querySelector('.room-tool-note[data-open="true"]');
      states.push([button.getAttribute('aria-label'), button.getAttribute('aria-expanded'), note.textContent]);
    }
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await settle();
    return { states, dismissed: !document.querySelector('.room-tool-note[data-open="true"]') };
  `);
  assert.deepEqual(controls.states.map(([name, expanded]) => [name, expanded]), [
    ['Appearance', 'true'], ['Archive', 'true'], ['Save', 'true'],
  ]);
  assert.match(controls.states[0][2], /Scene.*Text.*Cursor.*Sound/);
  assert.match(controls.states[1][2], /Archive.*New manuscript/);
  assert.match(controls.states[2][2], /Save.*Export as text/);
  assert.equal(controls.dismissed, true);

  await contents.executeJavaScript("document.querySelector('.room-review-trigger').click()");
  const blank = await roomCheck(contents, `
    choose('Sample manuscript', 2);
    await settle();
    body().focus();
    return [title().textContent, body().textContent, Boolean(document.querySelector('.room-ember'))];
  `);
  assert.deepEqual(blank, ['', '', false]);
  await contents.insertText('A quiet morning.');
  assert.equal(await roomCheck(contents, 'return body().textContent;'), 'A quiet morning.');

  const long = await roomCheck(contents, `
    choose('Sample manuscript', 1);
    await document.fonts.ready;
    await settle();
    const stage = document.querySelector('.writing-review-stage');
    stage.scrollTop = stage.scrollHeight;
    return [body().textContent.length > 1000, stage.scrollTop > 0, body().scrollHeight <= body().clientHeight + 1];
  `);
  assert.deepEqual(long, [true, true, true]);

  await roomCheck(contents, "choose('Sample manuscript', 0); await settle();");
  await capture(contents, 'room-review');
  await captureRoomStudies(contents);
  const originalSize = window.getContentSize();
  window.setContentSize(476, 720);
  const resized = await roomCheck(contents, `
    await settle();
    const room = document.querySelector('.writing-room').getBoundingClientRect();
    return innerWidth <= 480 && room.right <= innerWidth && document.documentElement.scrollWidth === innerWidth;
  `);
  assert.equal(resized, true);
  window.setContentSize(...originalSize);
}

async function verifyRoomPointer(contents) {
  // The instrument checks just switched views and restored the scroll
  // position. Clear the prior pointer hit before measuring the new toolbar.
  await contents.debugger.sendCommand('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
  const point = await roomCheck(contents, `
    await settle();
    const button = document.querySelector('.room-tools button');
    const rect = button.getBoundingClientRect();
    const x = rect.x + rect.width / 2;
    const y = rect.y + rect.height / 2;
    return { x, y, hit: button.contains(document.elementFromPoint(x, y)) };
  `);
  assert.equal(point.hit, true, 'The Appearance button must be the pointer target after scroll restoration');
  const position = { x: point.x, y: point.y };
  await contents.debugger.sendCommand('Input.dispatchMouseEvent', { type: 'mouseMoved', ...position });
  const hover = await roomCheck(contents, `
    const button = document.querySelector('.room-tools button');
    const tooltip = button.querySelector('.room-tooltip');
    const deadline = performance.now() + 1800;
    while (getComputedStyle(tooltip).opacity !== '1' && performance.now() < deadline) await settle();
    return [getComputedStyle(button).color, getComputedStyle(tooltip).opacity];
  `);
  assert.deepEqual(hover, ['rgb(196, 170, 126)', '1']);
  await contents.debugger.sendCommand('Input.dispatchMouseEvent', {
    type: 'mousePressed', button: 'left', buttons: 1, clickCount: 1, ...position,
  });
  const pressed = await roomCheck(contents, `
    await new Promise((resolve) => setTimeout(resolve, 130));
    const start = document.querySelector('.room-tools button');
    return Number.parseFloat(getComputedStyle(start.querySelector('svg')).scale) < 1 &&
      start.getBoundingClientRect().width === 42;
  `);
  assert.equal(pressed, true);
  await contents.debugger.sendCommand('Input.dispatchMouseEvent', {
    type: 'mouseReleased', button: 'left', buttons: 0, clickCount: 1, ...position,
  });
  await roomCheck(contents, `
    await settle();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await settle();
  `);
}

async function captureRoomStudies(contents) {
  const directory = process.env.POLARIS_CAPTURE_DIR;
  const prefix = process.env.POLARIS_CAPTURE_PREFIX;
  const canCapture = directory && (!prefix || 'room-literary'.startsWith(prefix));
  const studies = ['literary', 'modern', 'silent'];
  const viewports = canCapture ? [[1920, 1080], [1366, 768], [480, 720]] : [[480, 720]];

  try {
    for (const [width, height] of viewports) {
      await contents.debugger.sendCommand('Emulation.setDeviceMetricsOverride', {
        width, height, deviceScaleFactor: 1, mobile: false,
      });

      for (const [index, study] of studies.entries()) {
        const result = await roomCheck(contents, `
          choose('Layout study', ${index});
          await settle();
          document.querySelector('.writing-review-tools .replay-button').click();
          await document.fonts.ready;
          await settle();
          const room = document.querySelector('.writing-room');
          const manuscript = document.querySelector('.room-manuscript').getBoundingClientRect();
          const ember = document.querySelector('.room-ember').getBoundingClientRect();
          return {
            study: room.dataset.study, width: innerWidth, height: innerHeight,
            full: !document.querySelector('.writing-review-header'),
            fits: manuscript.left > 0 && manuscript.right < innerWidth && document.documentElement.scrollWidth === innerWidth,
            ember: [ember.width, ember.height],
          };
        `);
        assert.deepEqual(result, { study, width, height, full: true, fits: true, ember: [5, 5] });
        if (canCapture) await captureRoomViewport(contents, directory, `room-${study}-${width}`, width, height);
        await roomCheck(contents, "document.querySelector('.room-review-trigger').click(); await settle();");
      }
    }

    await contents.debugger.sendCommand('Emulation.setDeviceMetricsOverride', {
      width: 1366, height: 768, deviceScaleFactor: 1, mobile: false,
    });
    const surface = await roomCheck(contents, `
      choose('Layout study', 0);
      choose('Surface finish', 1);
      await settle();
      const room = document.querySelector('.writing-room');
      const grain = getComputedStyle(room, '::before').backgroundImage;
      const image = new Image();
      image.src = grain.slice(5, -2);
      await image.decode();
      return room.dataset.grain;
    `);
    assert.equal(surface, 'true');
    if (canCapture) {
      await roomCheck(contents, "document.querySelector('.writing-review-tools .replay-button').click(); await settle();");
      await captureRoomViewport(contents, directory, 'room-literary-grain-1366', 1366, 768);
      await roomCheck(contents, "document.querySelector('.room-review-trigger').click(); await settle();");
    }
    await roomCheck(contents, "choose('Surface finish', 0); await settle();");

    if (canCapture) {
      for (const [index, name] of [[1, 'long'], [2, 'blank']]) {
        await roomCheck(contents, `
          choose('Sample manuscript', ${index});
          await settle();
          document.querySelector('.writing-review-tools .replay-button').click();
          await settle();
        `);
        await captureRoomViewport(contents, directory, `room-literary-${name}-1366`, 1366, 768);
        await roomCheck(contents, "document.querySelector('.room-review-trigger').click(); await settle();");
      }
    }
  } finally {
    await contents.debugger.sendCommand('Emulation.clearDeviceMetricsOverride');
  }
}

async function captureRoomViewport(contents, directory, name, width, height) {
  const { data } = await contents.debugger.sendCommand('Page.captureScreenshot', {
    format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width, height, scale: 1 },
  });
  await writeFile(join(directory, `${name}.png`), Buffer.from(data, 'base64'));
}

async function verifyOpening(window) {
  const contents = window.webContents;
  const launch = await openingCheck(contents, `
    await until(() => document.querySelector('.arrival-layer')); // The very first thing drawn
    const startsCovered = Boolean(overlay()) && document.querySelector('.arrival-layer').inert;
    await until(cameraAnimation);
    const duration = cameraAnimation().effect.getTiming().duration;
    const title = overlay().querySelector('svg title').textContent;
    const layers = [...overlay().querySelectorAll('svg g[id]')].map((layer) => layer.id);
    await until(() => !overlay());
    const blank = document.querySelector('.room-prose').textContent === '';
    return {
      startsCovered, duration, title, layers,
      arrived: !document.querySelector('.arrival-layer').inert && blank,
    };
  `);
  assert.equal(launch.startsCovered, true);
  assert.equal(launch.duration, 4200);
  assert.match(launch.title, /Original Refined/);
  assert.deepEqual(launch.layers.sort(), [
    'celestial-rings', 'decorative-marks', 'engraving-details', 'primary-star', 'secondary-rays',
  ]);
  assert.equal(launch.arrived, true);
  await capture(contents, 'entrance-arrival');

  console.log('Testing chrome');
  await verifyLivingInterface(window, capture);
  console.log('Testing editing');
  await verifyInstrument(window, capture);
  await verifyWritingRoom(window);
  console.log('Testing typography');
  await verifyTypography(window, capture);
  console.log('Testing atmospheres');
  await require('./atmospheres.cjs').verifyAtmospheres(contents);
  await contents.executeJavaScript("document.querySelector('.writing-review nav button').click()");
  for (const [index, expected] of [2400, 3400, 4200].entries()) {
    const result = await openingCheck(contents, `
      const option = document.querySelectorAll('.timing-options button')[${index}];
      option.click();
      await until(() => option.getAttribute('aria-pressed') === 'true');
      replay();
      await until(cameraAnimation);
      const animation = cameraAnimation();
      const duration = animation.effect.getTiming().duration;
      await until(() => !overlay());
      return [duration, !document.querySelector('.arrival-layer').inert];
    `);
    assert.deepEqual(result, [expected, true]);
  }

  const interruptions = await openingCheck(contents, `
    replay();
    await until(cameraAnimation);
    escape();
    await until(() => !overlay());

    replay();
    await until(cameraAnimation);
    overlay().querySelector('button').click();
    await until(() => !overlay());

    replay();
    await until(cameraAnimation);
    const previous = cameraAnimation();
    replay();
    await until(() => cameraAnimation() && cameraAnimation() !== previous);
    const oldRunStopped = previous.playState === 'idle';
    cameraAnimation().cancel();
    await until(() => !overlay());
    return [oldRunStopped, !document.querySelector('.arrival-layer').inert];
  `);
  assert.deepEqual(interruptions, [true, true]);

  await openingCheck(contents, 'replay(); await until(cameraAnimation);');
  try {
    await contents.debugger.sendCommand('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
    });
    const reduced = await openingCheck(contents, `
      await until(() => !overlay() && document.querySelector('.replay-button').disabled);
      return [matchMedia('(prefers-reduced-motion: reduce)').matches, !document.querySelector('.arrival-layer').inert];
    `);
    assert.deepEqual(reduced, [true, true]);
  } finally {
    await contents.debugger.sendCommand('Emulation.setEmulatedMedia', { features: [] });
  }
  await openingCheck(contents, "await until(() => !document.querySelector('.replay-button').disabled);");
  await capture(contents, 'entrance-motion-review');

  if (process.env.POLARIS_CAPTURE_DIR && (!process.env.POLARIS_CAPTURE_PREFIX || process.env.POLARIS_CAPTURE_PREFIX === 'entrance-')) {
    await contents.executeJavaScript("document.querySelectorAll('.timing-options button')[1].click()");
    for (const [name, time] of [['awakening', 450], ['presence', 1800], ['passage', 2450], ['dissolve', 2950]]) {
      await captureEntranceFrame(contents, name, time);
    }
  }

  const originalSize = window.getContentSize();
  await openingCheck(contents, 'replay(); await until(cameraAnimation);');
  window.setContentSize(476, 700);
  const fits = await openingCheck(contents, `
    await until(() => innerWidth <= 480);
    await new Promise(requestAnimationFrame);
    const stage = document.querySelector('.entrance-experience').getBoundingClientRect();
    const plate = overlay().querySelector('.entrance-plate').getBoundingClientRect();
    return document.documentElement.scrollWidth <= innerWidth && plate.left >= stage.left && plate.right <= stage.right;
  `);
  assert.equal(fits, true);
  await openingCheck(contents, 'await until(() => !overlay());');
  if (process.env.POLARIS_CAPTURE_DIR && (!process.env.POLARIS_CAPTURE_PREFIX || process.env.POLARIS_CAPTURE_PREFIX === 'entrance-')) {
    await captureEntranceFrame(contents, 'presence-narrow', 1800, false);
  }
  window.setContentSize(...originalSize);
  await contents.executeJavaScript("document.querySelector('.motion-heading nav button').click()");
}

async function captureEntranceFrame(contents, name, time, crop = true) {
  await openingCheck(contents, `
    replay();
    await until(cameraAnimation);
    const animations = document.querySelector('.entrance-experience').getAnimations({ subtree: true });
    animations.forEach((animation) => animation.pause());
    await Promise.all(animations.map((animation) => animation.ready));
    animations.forEach((animation) => { animation.currentTime = ${time}; });
    await new Promise((resolve) => setTimeout(resolve, 120));
  `);
  await capture(contents, `entrance-${name}`, { waitForAnimations: false, crop });
  await openingCheck(contents, 'escape(); await until(() => !overlay());');
}

async function verifyRefinements(contents) {
  const refinements = ['original', 'celestial', 'literary'];
  for (const [index, refinement] of refinements.entries()) {
    for (const [surfaceIndex, surface] of ['midnight', 'paper'].entries()) {
      const state = await contents.executeJavaScript(`(async () => {
        document.querySelectorAll('.refinement-switch button')[${index}].click();
        document.querySelectorAll('.surface-switch button')[${surfaceIndex}].click();
        await new Promise(requestAnimationFrame);
        const specimen = document.querySelector('.specimen');
        const symbols = [...specimen.querySelectorAll('.north-star')];
        const wordmark = specimen.querySelector('.wordmark');
        const masks = symbols.map((symbol) => getComputedStyle(symbol).maskImage);
        await Promise.all(masks.map((mask) => {
          const image = new Image();
          image.src = mask.slice(5, -2);
          return image.decode();
        }));
        return {
          refinement: specimen.dataset.refinement,
          surface: specimen.dataset.surface,
          sizes: symbols.map((symbol) => symbol.getBoundingClientRect().width),
          masks,
          treatment: wordmark.dataset.treatment,
          weight: getComputedStyle(wordmark).fontWeight,
        };
      })()`);

      assert.equal(state.refinement, refinement);
      assert.equal(state.surface, surface);
      assert.ok(state.sizes[0] >= 196);
      assert.deepEqual(state.sizes.slice(1), [48, 24, 32]);
      for (const [maskIndex, variant] of ['ceremonial', 'application', 'toolbar', 'toolbar'].entries()) {
        assert.match(state.masks[maskIndex], new RegExp(`/assets/${refinement}-${variant}-[\\w-]+\\.svg`));
      }
      assert.equal(state.treatment, 'celestial');
      assert.equal(state.weight, '470');
      await capture(contents, `${refinement}-${surface}`);
    }
  }

  const classical = await contents.executeJavaScript(`(async () => {
    document.querySelector('.refinement-switch button').click();
    document.querySelector('.surface-switch button').click();
    document.querySelector('.type-option').click();
    await new Promise(requestAnimationFrame);
    const wordmark = document.querySelector('.artwork .wordmark');
    return [wordmark.dataset.treatment, getComputedStyle(wordmark).fontWeight];
  })()`);
  assert.deepEqual(classical, ['classical', '500']);
  await capture(contents, 'original-classical');
}

async function capture(contents, name, { waitForAnimations = true, crop = false } = {}) {
  const directory = process.env.POLARIS_CAPTURE_DIR;
  const prefix = process.env.POLARIS_CAPTURE_PREFIX;
  if (!directory || (prefix && !name.startsWith(prefix))) return;

  await contents.executeJavaScript(`(async () => {
    await document.fonts.ready;
    await new Promise(requestAnimationFrame);
    if (${waitForAnimations}) await Promise.all(document.getAnimations().map((animation) => animation.finished));
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    return null;
  })()`);
  const bounds = crop ? await contents.executeJavaScript(`(() => {
    const rect = document.querySelector('.entrance-experience').getBoundingClientRect();
    return { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) };
  })()`) : undefined;
  const image = await contents.capturePage(bounds);
  await writeFile(join(directory, `${name}.png`), image.toPNG());
}

require('../dist/main/main.cjs');
