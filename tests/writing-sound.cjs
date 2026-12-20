const assert = require('node:assert/strict');
const { clipboard, ClipboardItem } = require('electron');
const { bodyText, key, replace, runInRoom } = require('./writing-instrument.cjs');

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function verifyWritingSound(window) {
  const contents = window.webContents;
  const run = source => runInRoom(contents, source);
  const cdp = (method, params) => contents.debugger.sendCommand(method, params);
  const click = selector => contents.executeJavaScript(
    'document.querySelector(' + JSON.stringify(selector) + ').click(); true', true,
  );
  const studio = '.sound-studio';
  const power = studio + ' input[type=checkbox]';
  const changes = () => contents.executeJavaScript('audioProbe.starts.splice(0)');
  const play = name => contents.executeJavaScript(`
    [...document.querySelectorAll('.sound-studio button')].find(b => b.textContent === ${JSON.stringify(name)}).click();
    true
  `, true);

  await contents.executeJavaScript(`(() => {
    const start = AudioBufferSourceNode.prototype.start;
    const stop = AudioBufferSourceNode.prototype.stop;
    const decode = AudioContext.prototype.decodeAudioData;
    const active = new Set();
    window.audioProbe = {starts:[], stops:0, peak:0, decoded:0, context:null, events:[], late:0, tones:[]};
    const settle = AudioParam.prototype.setTargetAtTime;
    AudioParam.prototype.setTargetAtTime = function(value, ...rest) {
      if (value > 1000) audioProbe.tones.push(Math.round(value)); // Only the tone is in this range
      return settle.call(this, value, ...rest);
    };
    const listener = event => audioProbe.events.push([
      event.type,event.data,event.inputType,event.isComposing,event.isTrusted,document.activeElement === event.target,
    ]);
    const eventTypes = ['compositionstart','compositionupdate','compositionend','beforeinput','input'];
    for (const type of eventTypes) document.addEventListener(type,listener,true);
    AudioContext.prototype.decodeAudioData = async function(...args) {
      audioProbe.context = this;
      const bank = await decode.apply(this,args);
      audioProbe.decoded++;
      return bank;
    };
    AudioBufferSourceNode.prototype.start = function(when, offset, duration) {
      audioProbe.late = Math.max(audioProbe.late, when - this.context.currentTime);
      const result = start.call(this,when,offset,duration);
      active.add(this);
      this.addEventListener('ended',()=>active.delete(this),{once:true});
      audioProbe.peak = Math.max(audioProbe.peak, active.size);
      audioProbe.starts.push(Math.floor((offset+.001)/.6));
      return result;
    };
    AudioBufferSourceNode.prototype.stop = function(...args) {
      const result = stop.apply(this,args);
      audioProbe.stops++;
      active.delete(this);
      return result;
    };
    audioProbe.restore = () => {
      AudioParam.prototype.setTargetAtTime = settle;
      AudioContext.prototype.decodeAudioData = decode;
      AudioBufferSourceNode.prototype.start = start;
      AudioBufferSourceNode.prototype.stop = stop;
      for (const type of eventTypes) document.removeEventListener(type,listener,true);
    };
  })()`);
  try {
    await click('.sound-studio-link');
    assert.equal(await run(`return document.querySelector('${power}').checked`), false);
    await replace(contents, 'body', 'The rain.');
    assert.deepEqual(await changes(), []);
    assert.equal(await contents.executeJavaScript('audioProbe.context === null'), true);
    await play('Character');
    for (let i = 0; i < 25 && !await contents.executeJavaScript('audioProbe.starts.length'); i++) await delay(80);
    assert.deepEqual(await changes(), [0]);
    assert.equal(await contents.executeJavaScript('audioProbe.decoded'), 1); // Only the chosen voice is read
    await play('Rapid sample');
    await delay(650);
    assert.deepEqual(await changes(), [0,0,1,0,0,2,0,3,0]);

    await click(power);
    await delay(160);
    for (const [operation, expected] of [
      [() => contents.insertText('a'), 0],
      [() => contents.insertText(' '), 1],
      [() => key(contents, 'Backspace'), 2],
      [() => key(contents, 'Enter'), 3],
    ]) {
      await operation();
      assert.deepEqual(await changes(), [expected]);
      await delay(145);
    }

    await cdp('Input.imeSetComposition', { text: 'e', selectionStart: 1, selectionEnd: 1 });
    await cdp('Input.imeSetComposition', { text: 'é', selectionStart: 1, selectionEnd: 1 });
    assert.deepEqual(await changes(), []);
    await cdp('Input.insertText', { text: 'é' });
    await run('await frame();');
    assert.deepEqual(await changes(), [0], JSON.stringify(await contents.executeJavaScript('audioProbe.events.slice(-15)')));
    assert.match(await bodyText(contents), /é$/u);
    await delay(150);
    await cdp('Input.imeSetComposition', { text: 'x', selectionStart: 1, selectionEnd: 1 });
    await cdp('Input.imeSetComposition', { text: '', selectionStart: 0, selectionEnd: 0 });
    assert.deepEqual(await changes(), []);
    await key(contents, 'z', 2);
    await key(contents, 'y', 2);
    await key(contents, 'ArrowLeft');
    await key(contents, 'ArrowRight', 8);
    await run(`body.blur(); body.focus();
      body.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:'x'}));
      body.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:'x'}));
      await frame();
    `);
    assert.deepEqual(await changes(), []);

    if (process.env.POLARIS_NATIVE_CLIPBOARD === '1') {
      const original = await clipboard.read();
      const snapshot = await Promise.all(original.map(async item => new ClipboardItem(Object.fromEntries(
        await Promise.all(item.types.map(async type => [type, await item.getType(type)])),
      ))));
      try {
        await clipboard.writeText('A pasted paragraph.\nNo cascade.');
        await key(contents, 'v', 2);
        assert.match(await bodyText(contents), /No cascade\./u);
        assert.deepEqual(await changes(), []);
      } finally {
        if (snapshot.length) await clipboard.write(snapshot);
        else clipboard.clear();
      }
    }

    await replace(contents, 'body', 'The ');
    await delay(1600);
    await contents.executeJavaScript('audioProbe.tones.length = 0');
    for (const letter of 'quick red fox') {
      await contents.insertText(letter);
      await delay(45);
    }
    const tones = await contents.executeJavaScript('audioProbe.tones.slice()');
    assert.ok(tones[0] > 7000 && tones.at(-1) < 5200 && tones.every((tone, i) => !i || tone <= tones[i - 1]), 'Pace: ' + tones);
    assert.equal(await contents.executeJavaScript('audioProbe.late'), 0, 'A touch was scheduled for later');
    const rapid = await changes();
    assert.ok(rapid.length > 0 && rapid.length <= 'quick red fox'.length);
    assert.match(await bodyText(contents), /quick red fox$/u);
    assert.ok(await contents.executeJavaScript('audioProbe.peak <= 6'));

    await delay(150);
    await run(`
      const select = document.querySelector('${studio} select');
      for (const id of ['ivory','amber','manuscript','ivory','amber']) {
        select.value = id;
        select.dispatchEvent(new Event('change', { bubbles: true }));
        await frame();
      }
      while (audioProbe.decoded < 4) await frame();
      body.focus();
    `);
    await contents.insertText('!');
    assert.deepEqual(await changes(), [0]);

    // Pause immediately after playback scheduling and clear every live voice.
    await play('Paragraph');
    assert.deepEqual(await changes(), [3]);
    const previousStops = await contents.executeJavaScript('audioProbe.stops');
    await click(power);
    assert.ok(await contents.executeJavaScript('audioProbe.stops') > previousStops);
    await contents.insertText('Q');
    assert.deepEqual(await changes(), []);

    await click(power);
    await delay(100);
    await run(`document.querySelector('${studio} input[type=range]').focus();`);
    await key(contents, 'Home');
    await run('body.focus();');
    assert.equal(await run(`return document.querySelector('${studio} input[type=range]').value`), '0');
    await contents.insertText('Z');
    assert.deepEqual(await changes(), []);
    await play('Reset sound');
    assert.equal(await run(`return document.querySelector('${power}').checked`), false);

    await click(power);
    await click('.writing-review nav button:last-child');
    await run(`document.querySelector('[aria-label="Appearance"]').click(); await frame();
      document.querySelector('[data-section="sound"]').click(); await frame();`);
    assert.equal(await run('return document.querySelector(".writing-sound input[type=checkbox]").checked'), false);
    await replace(contents, 'body', 'Writing Room remains quiet.');
    await contents.insertText('!');
    assert.deepEqual(await changes(), []);
    assert.equal(await contents.executeJavaScript('audioProbe.decoded'), 4);
    console.log('Writing sound: actual Web Audio, four native actions, IME commit/cancel, silence rules, gain mute, voice cap and review isolation passed.');
  } finally {
    await contents.executeJavaScript('audioProbe.restore(); delete window.audioProbe;');
  }
}

module.exports = { verifyWritingSound };
