const assert = require('node:assert/strict');
const { mkdir, writeFile } = require('node:fs/promises');
const { join } = require('node:path');

function inspect(contents, source) {
  return contents.executeJavaScript(`(async () => {
    const room = document.querySelector('.writing-room');
    const body = room.querySelector('.room-prose');
    const toolbar = room.querySelector('.room-toolbar');
    const controls = [...toolbar.querySelectorAll('.room-tools > button')];
    const appearance = toolbar.querySelector('[aria-label="Appearance"]');
    const opacity = () => Number(getComputedStyle(controls[0]).opacity);
    const panel = () => toolbar.querySelector('.control-panel');
    const escape = () => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    async function until(check) {
      const deadline = performance.now() + 3500;
      while (!check()) {
        if (performance.now() > deadline) throw new Error('Unsettled room interaction: ' + check);
        await new Promise(requestAnimationFrame);
      }
    }
    ${source}
  })()`);
}

function tap(contents, keyCode, modifiers) {
  contents.sendInputEvent({ type: 'keyDown', keyCode, modifiers });
  contents.sendInputEvent({ type: 'keyUp', keyCode, modifiers });
}

async function editorKeys(contents, keys) {
  for (const key of keys) {
    await contents.debugger.sendCommand('Input.dispatchKeyEvent', { ...key, type: 'keyDown' });
    await contents.debugger.sendCommand('Input.dispatchKeyEvent', { ...key, type: 'keyUp', text: undefined });
  }
}

function clearDraft(contents) {
  return editorKeys(contents, [
    { key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65, modifiers: 2 },
    { key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 },
  ]);
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function movePointer(contents, where) {
  const point = await inspect(contents, `
    const rect = toolbar.getBoundingClientRect();
    return { x: Math.round(rect.right - 120), y: ${where === 'toolbar' ? 'Math.round(rect.top + 32)' : 'Math.round(rect.bottom + 100)'} };
  `);
  contents.sendInputEvent({ type: 'mouseMove', ...point });
}

async function verifyLivingInterface(window, capture) {
  const contents = window.webContents;
  await movePointer(contents, 'body');
  await inspect(contents, 'body.focus();');
  for (const letter of 'A quiet') {
    await contents.insertText(letter);
    await pause(145);
  }
  // The count is throttled. Observe the two-word state before typing the
  // third word, while the editor still reports active writing.
  assert.equal(await inspect(contents, `
    await until(() => toolbar.querySelector('output').textContent === '2 words');
    return room.hasAttribute('data-writing');
  `), true);
  for (const letter of ' room.') {
    await contents.insertText(letter);
    await pause(145);
  }
  const writing = await inspect(contents, `
    await until(() => opacity() === .3 && toolbar.querySelector('output').textContent === '3 words');
    if (!room.hasAttribute('data-writing')) throw new Error('Count updated after Writing had ended');
    const selection = getSelection();
    selection.setBaseAndExtent(body.firstChild, 7, body.firstChild, 2);
    window.testLivingBody = body;
    const rect = body.getBoundingClientRect();
    return { bounds: [rect.x, rect.y, rect.width, rect.height], scroll: body.closest('[data-writing-scrollport]').scrollTop };
  `);

  await movePointer(contents, 'toolbar');
  await inspect(contents, 'await until(() => opacity() === 1);');
  await movePointer(contents, 'body');
  await inspect(contents, 'await until(() => !room.hasAttribute("data-writing") && toolbar.querySelector("output").textContent === "3 words");');

  tap(contents, 'F11');
  const solitude = await inspect(contents, `
    await until(() => room.hasAttribute('data-solitude') && opacity() === 0);
    const rect = body.getBoundingClientRect();
    const selection = getSelection();
    return {
      bounds: [rect.x, rect.y, rect.width, rect.height], scroll: body.closest('[data-writing-scrollport]').scrollTop,
      sameEditor: body === window.testLivingBody && body === document.activeElement,
      selection: [selection.anchorOffset, selection.focusOffset],
    };
  `);
  assert.deepEqual(solitude, { ...writing, sameEditor: true, selection: [7, 2] });
  assert.equal(window.isFullScreen(), false);
  tap(contents, 'Escape');
  await inspect(contents, 'await until(() => !room.hasAttribute("data-solitude") && opacity() === 1);');

  const keyboardFocus = await inspect(contents, `
    controls[0].focus();
    return document.activeElement === controls[0];
  `);
  assert.equal(keyboardFocus, true);
  tap(contents, 'Tab');
  const focusRing = await inspect(contents, `
    await until(() => document.activeElement === controls[1]);
    return controls[1].matches(':focus-visible') && getComputedStyle(controls[1]).outlineStyle === 'solid';
  `);
  assert.equal(focusRing, true);
  await editorKeys(contents, [{ key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' }]);
  await inspect(contents, 'await until(() => panel().dataset.open === "true" && panel().dataset.anchor === "archive");');
  tap(contents, 'Escape');
  await inspect(contents, `await until(() => panel().dataset.open === 'false' && document.activeElement === body);`);
  await inspect(contents, 'controls[0].focus();');
  await editorKeys(contents, [{ key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' }]);
  await inspect(contents, 'await until(() => panel().dataset.open === "true" && panel().dataset.anchor === "appearance");');
  assert.equal(await inspect(contents, "return document.activeElement.dataset.section;"), 'atmosphere');
  for (const [key, windowsVirtualKeyCode, section] of [
    ['ArrowRight', 39, 'typography'], ['End', 35, 'sound'], ['ArrowLeft', 37, 'instrument'], ['Home', 36, 'atmosphere'],
  ]) {
    await editorKeys(contents, [{ key, code: key, windowsVirtualKeyCode }]);
    const tabState = await inspect(contents, `
      await until(() => document.activeElement.dataset.section === '${section}');
      return [document.activeElement.ariaSelected, document.activeElement.matches(':focus-visible'),
        panel().querySelectorAll('[role="tabpanel"]:not([hidden])').length];
    `);
    assert.deepEqual(tabState, ['true', true, 1]);
  }
  const rapid = await inspect(contents, `
    const tabs = [...panel().querySelectorAll('[role="tab"]')];
    const fixed = () => [panel().offsetLeft,panel().offsetTop,panel().offsetWidth,panel().offsetHeight,
      ...['x','y','width','height'].map(key=>body.getBoundingClientRect()[key])];
    const start = fixed();
    let stable = true;
    for (const index of [1,3,2,0,3,1,0,2,3]) {
      tabs[index].click();
      await new Promise(requestAnimationFrame);
      const view = document.getElementById(tabs[index].getAttribute('aria-controls'));
      stable &&= tabs[index].ariaSelected === 'true' && !view.hidden &&
        panel().querySelectorAll('[role="tabpanel"]:not([hidden])').length === 1 &&
        view.getAnimations().length <= 1 && JSON.stringify(start) === JSON.stringify(fixed());
    }
    return [stable, panel().querySelector('[role="tab"][tabindex="0"]').dataset.section];
  `);
  assert.deepEqual(rapid, [true, 'sound']);
  tap(contents, 'Escape');
  const restored = await inspect(contents, `
    await until(() => panel().dataset.open === 'false' && document.activeElement === body);
    return [getSelection().anchorOffset, getSelection().focusOffset];
  `);
  assert.deepEqual(restored, [7, 2]);

  await inspect(contents, `
    for (let index = 0; index < 8; index++) {
      controls[index % 3].click();
      await new Promise(requestAnimationFrame);
    }
    body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    await until(() => panel().dataset.open === 'false' && getComputedStyle(panel()).visibility === 'hidden');
  `);
  assert.equal(await inspect(contents, `
    let immediate = true;
    for (let index = 0; index < 8; index++) {
      appearance.click();
      await new Promise(requestAnimationFrame);
      immediate &&= panel().inert === (index % 2 === 1);
    }
    return immediate;
  `), true);

  const size = window.getContentSize();
  await movePointer(contents, 'body');
  tap(contents, 'F11');
  await inspect(contents, 'await until(() => room.hasAttribute("data-solitude"));');
  // Focus emulation is scoped to Chromium. Restore the native window if
  // Windows minimized it between keyboard and geometry checks.
  if (window.isMinimized()) window.restore();
  if (!window.isFocused()) window.focus();
  window.setContentSize(476, 720);
  try {
    await inspect(contents, `
      try { await until(() => innerWidth <= 480); }
      catch (error) { throw Error(error.message + ' (width ' + innerWidth + ', DPR ' + devicePixelRatio + ')'); }
    `);
  } catch (error) {
    throw new Error(String(error) + ', native size ' + window.getContentSize() +
      ', visible ' + window.isVisible() + ', focused ' + window.isFocused() +
      ', minimized ' + window.isMinimized() + ', maximized ' + window.isMaximized());
  }
  await movePointer(contents, 'body');
  await inspect(contents, `
    await until(() => innerWidth <= 480 && opacity() === 0);
    if (body !== window.testLivingBody || document.activeElement !== body || getSelection().focusOffset !== 2) {
      throw new Error('Resize disturbed the native editor');
    }
  `);
  tap(contents, 'Escape');
  await inspect(contents, 'await until(() => !room.hasAttribute("data-solitude"));');
  window.setContentSize(...size);

  try {
    await contents.debugger.sendCommand('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
    });
    await movePointer(contents, 'body');
    tap(contents, 'F11');
    const reduced = await inspect(contents, `
      await until(() => room.hasAttribute('data-solitude'));
      return [opacity(), getComputedStyle(controls[0]).transitionDuration, getComputedStyle(panel()).transitionDuration];
    `);
    assert.deepEqual(reduced, [0, '0s, 0s, 0s', '0s, 0s, 0s']);
    tap(contents, 'Escape');
    await inspect(contents, 'await until(() => !room.hasAttribute("data-solitude"));');
    const quietTabs = await inspect(contents, `
      appearance.click();
      await until(() => panel().dataset.open === 'true' && panel().dataset.anchor === 'appearance');
      const sound = panel().querySelector('[data-section="sound"]');
      sound.click();
      await until(() => sound.ariaSelected === 'true');
      return panel().getAnimations({subtree:true}).length;
    `);
    assert.equal(quietTabs, 0);
    await inspect(contents, 'escape();');
  } finally {
    await contents.debugger.sendCommand('Emulation.setEmulatedMedia', { features: [] });
  }

  await inspect(contents, 'body.focus();');
  await editorKeys(contents, [{ key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, modifiers: 2 }]);
  const undone = await inspect(contents, 'return body.textContent;');
  assert.ok(undone !== 'A quiet room.' && 'A quiet room.'.startsWith(undone));
  await clearDraft(contents);
  await inspect(contents, 'await until(() => body.textContent === "");');
  if (process.env.POLARIS_RECORD_INTERACTION === '1' && process.env.POLARIS_CAPTURE_DIR) {
    await inspect(contents, 'room.querySelector(".room-title").focus();');
    await contents.insertText('A room at dusk');
    await inspect(contents, 'body.focus();');
    await contents.insertText('The last light had left the fields.\n\nI kept the window open');
    await inspect(contents, 'await until(() => opacity() === 1 && toolbar.querySelector("output").textContent === "12 words");');
    await recordInteractions(contents, process.env.POLARIS_CAPTURE_DIR, capture);
    await clearDraft(contents);
    await inspect(contents, 'await until(() => body.textContent === "");');
  }

  await inspect(contents, `
    delete window.testLivingBody;
    toolbar.querySelector('.room-review-trigger').click();
    await until(() => document.querySelector('.writing-review'));
  `);
  const review = await inspect(contents, `
    const selector = document.querySelector('[aria-label="Interaction state"]');
    selector.querySelector('button:nth-child(3)').click();
    await until(() => room.dataset.preview === 'writing');
    document.querySelector('.writing-review-tools button.review-link').click();
    await until(() => room.dataset.preview === 'presence');
    await until(() => room.dataset.preview === 'writing');
    await until(() => room.dataset.preview === 'solitude');
    await until(() => room.dataset.preview === 'presence');
    await until(() => !room.dataset.preview);
    return Boolean(document.querySelector('[aria-label="Sample manuscript"]'));
  `);
  assert.equal(review, true);
  await inspect(contents, `
    document.querySelector('.writing-review nav button:last-child').click();
    await until(() => !document.querySelector('.writing-review'));
  `);
  await verifyWritingRefinements(contents, capture);
}

async function verifyWritingRefinements(contents, capture) {
  const fields = 'const title = room.querySelector(".room-title");';
  assert.deepEqual(await inspect(contents, `${fields} return [title.spellcheck, body.spellcheck];`), [false, false]);

  await inspect(contents, `
    controls[0].click();
    await until(() => panel().dataset.open === 'true');
    panel().querySelector('[data-option="spelling"] input').click();
    await until(() => body.spellcheck);
  `);
  assert.equal(await inspect(contents, `${fields} return title.spellcheck;`), true);
  await inspect(contents, `
    panel().querySelector('[data-option="spelling"] input').click();
    await until(() => !body.spellcheck);
    escape();
    await until(() => panel().dataset.open === 'false');
  `);
  assert.equal(await inspect(contents, `${fields} return title.spellcheck;`), false);

  if (process.env.POLARIS_CAPTURE_PREFIX !== 'writing-review-') return;
  await inspect(contents, `${fields} title.focus();`);
  await editorKeys(contents, [{ key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65, modifiers: 2 }]);
  await contents.insertText('A room at dusk');
  await inspect(contents, 'body.focus();');
  await contents.insertText('The last light had left the fields. I kept the window open until the garden went quiet.\n\nBy then there was only the rain.');
  await inspect(contents, `
    body.blur();
    await until(() => !room.hasAttribute('data-writing') && opacity() === 1 &&
      toolbar.querySelector('output').textContent === '24 words');
  `);

  const measure = `
    ${fields}
    const bounds = body.getBoundingClientRect();
    return { size: parseFloat(getComputedStyle(title).fontSize), x: bounds.x, y: bounds.y, width: bounds.width };
  `;
  const refined = await inspect(contents, measure);
  await capture(contents, 'writing-review-refined');
  await inspect(contents, 'room.style.setProperty("--room-title-scale", "1");');
  const original = await inspect(contents, measure);
  await capture(contents, 'writing-review-original');
  await inspect(contents, 'room.style.removeProperty("--room-title-scale"); body.focus();');
  await clearDraft(contents);
  assert.equal(Math.round(100 * refined.size / original.size), 83);
  assert.deepEqual([refined.x, refined.y, refined.width], [original.x, original.y, original.width]);
}

async function recordInteractions(contents, directory, capture) {
  const frames = join(directory, 'interaction-frames');
  await mkdir(frames, { recursive: true });
  let recording = true;
  const loop = (async () => {
    const started = Date.now();
    let frame = 0;
    while (recording) {
      const image = await contents.capturePage();
      const elapsed = Date.now() - started;
      await writeFile(join(frames, `${String(frame++).padStart(3, '0')}-${String(elapsed).padStart(5, '0')}.jpg`),
        image.resize({ width: 920 }).toJPEG(85));
      await pause(65);
    }
  })();
  try {
    await pause(560);
    await inspect(contents, 'const s = getSelection(); s.collapseToEnd();');
    for (const letter of ' in the rain') {
      await contents.insertText(letter);
      await pause(55);
    }
    await pause(540);
    await movePointer(contents, 'toolbar');
    await pause(520);
    await inspect(contents, 'controls[0].click();');
    await pause(700);
    tap(contents, 'Escape');
    await movePointer(contents, 'body');
    await pause(520);
    tap(contents, 'F11');
    await pause(760);
    await capture(contents, 'living-solitude');
    tap(contents, 'Escape');
    await pause(670);
  } finally {
    recording = false;
    await loop;
  }
}

module.exports = { verifyLivingInterface };
