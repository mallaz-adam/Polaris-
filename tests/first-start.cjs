const assert = require('node:assert/strict');

/** What someone who has just installed Polaris finds: the typewriter, Silent Winter beside a midnight page, and the introduction. */
async function verifyFirstStart(window) {
  const contents = window.webContents;
  const run = (source) => contents.executeJavaScript(`(async () => {
    const frame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const q = (selector) => document.querySelector(selector);
    const until = async (test, label) => {
      const deadline = performance.now() + 12000;
      while (!test()) { if (performance.now() > deadline) throw new Error('Unsettled: ' + label); await frame(); }
    };
    ${source}
  })()`, true);

  await run(`await until(() => { q('.entrance-skip')?.click(); return !q('.entrance-overlay') && q('.room-prose'); }, 'the entrance');`);
  const first = await run(`
    const winter = () => q('[data-scene="winter"]'); // It appears a moment after the page
    await until(() => winter()?.hasAttribute('data-shown') && winter().scene?.inspect().snowing > 0, 'Silent Winter snowing');
    const then = winter().scene.inspect().time;
    await until(() => winter().scene.inspect().time > then, 'Silent Winter moving');
    await until(() => q('.carriage'), 'the typewriter');
    return {
      page: q('.writing-room').dataset.atmosphere, flow: q('.writing-room').dataset.flow,
      steps: [...document.querySelectorAll('.welcome nav button')].map((button) => button.textContent),
      current: q('.welcome nav [aria-current]')?.textContent,
      typefaces: document.querySelectorAll('.welcome .type-choice').length,
      focused: document.activeElement === document.body,
    };`);
  assert.deepEqual(first, {
    page: 'midnight', flow: 'true', steps: ['Welcome', 'Place', 'Cursor', 'Text', 'Tools'], current: 'Welcome', typefaces: 4, focused: true,
  });

  // A typeface chosen in the introduction is the one the page uses, and it is kept.
  const chosen = await run(`
    q('.welcome nav button:nth-child(4)').click();
    await until(() => q('.welcome nav [aria-current]')?.textContent === 'Text', 'the Text step');
    q('.welcome .type-choice[data-preset="novelist"]').click();
    await until(() => q('.writing-room').dataset.typography === 'novelist', 'the new typeface');
    return q('.welcome .type-choice[data-preset="novelist"]').getAttribute('aria-pressed');`);
  assert.equal(chosen, 'true');

  // The first words send the introduction away, and the choices are remembered.
  await run(`q('.room-prose').focus();`);
  await contents.insertText('The first evening.');
  await run(`await until(() => !q('.welcome'), 'the introduction leaving');`);
  contents.reload();
  await new Promise((resolve) => contents.once('did-finish-load', resolve));
  const again = await run(`
    await until(() => { q('.entrance-skip')?.click(); return !q('.entrance-overlay') && q('.room-prose'); }, 'the entrance again');
    await until(() => q('[data-scene="winter"]')?.hasAttribute('data-shown'), 'Silent Winter again');
    return [q('.writing-room').dataset.typography, Boolean(q('.carriage')), Boolean(q('.welcome')), q('.room-prose').textContent];`);
  assert.deepEqual(again, ['novelist', true, false, 'The first evening.']);
  console.log('First start: the typewriter, Silent Winter on midnight, five introduction steps, and a typeface chosen there kept.');
}

module.exports = { verifyFirstStart };
