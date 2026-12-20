const assert = require('node:assert/strict');
const { mkdir, writeFile } = require('node:fs/promises');
const { join } = require('node:path');
const { runInRoom, replace, key, bodyText } = require('./writing-instrument.cjs');

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const dir = process.env.POLARIS_EMBER_DIR;

async function recording(c, name, action) {
  if (!dir) return;
  const folder = join(dir, name);
  await mkdir(folder, { recursive:true });
  const start = Date.now();
  const writes = [];
  function record(_, method, {sessionId, data}) {
    if (method !== 'Page.screencastFrame') return;
    writes.push(c.debugger.sendCommand('Page.screencastFrameAck', {sessionId}));
    writes.push(writeFile(join(folder, (Date.now()-start)+'.png'), Buffer.from(data,'base64')));
  }
  c.debugger.on('message',record);
  try {
    await c.debugger.sendCommand('Page.startScreencast',{format:'png',maxWidth:1200,maxHeight:880});
    await delay(300);
    await action();
    await delay(600);
  } finally {
    await c.debugger.sendCommand('Page.stopScreencast');
    c.debugger.off('message',record);
    await Promise.all(writes);
  }
}

async function verifyEmber(window) {
  const c = window.webContents;
  const run = steps => runInRoom(c, `
    const cube = document.querySelector('.live-ember');
    const port = body.closest('[data-writing-scrollport]');
    const room = body.closest('.writing-room');
    const click = async selector => { document.querySelector(selector).click(); await frame(); };
    const appearance = () => click('[aria-label="Appearance"]');
    const section = name => click('[data-section="' + name + '"]');
    const check = () => {
      const rect = cube.getBoundingClientRect(), s = getSelection();
      const r = s.rangeCount && s.getRangeAt(0).getBoundingClientRect();
      return {hidden:cube.hidden, focused:document.hasFocus(),active:document.activeElement.className,node:s.focusNode?.nodeName,color:getComputedStyle(document.activeElement).caretColor,
        x:rect.x+2.5,y:rect.y,w:rect.width,h:rect.height, dx:r?.height ? rect.x+2.5-r.x : null};
    };
    ${steps}
  `);
  const press = (name, mods=0) => key(c,name,mods);
  const media = value => c.debugger.sendCommand('Emulation.setEmulatedMedia',{features:value?[{name:'prefers-reduced-motion',value}]:[]});
  async function shot(name) {
    if (!dir) return;
    await delay(480);
    await writeFile(join(dir,name+'.png'),(await c.capturePage()).toPNG());
  }
  const samples = [];
  const painted = [];
  async function compareNative(label, fallback=false) {
    // Color only the real Chromium caret in the test window to isolate its pixels.
    const target = await run(`
      document.activeElement.style.caretColor='rgb(0,255,255)';
      await frame();
      return {...check(), rangeX:getSelection().getRangeAt(0).getBoundingClientRect().x, width:innerWidth};
    `);
    try {
      for (let attempt=0;attempt<5;attempt++) {
        const img=await c.capturePage();
        const buf=img.toBitmap(), {width,height}=img.getSize();
        const scale=width/target.width;
        const xs=[];
        for(let y=0;y<height;y++) for(let x=0;x<width;x++) {
          const i=4*(y*width+x);
          if(buf[i]>220 && buf[i+1]>220 && buf[i+2]<30) xs.push(x+.5);
        }
        if (xs.length>8) {
          const error=Math.abs(xs.reduce((a,b)=>a+b,0)/xs.length/scale-(fallback ? target.rangeX : target.x));
          if (fallback) {
            assert.ok(target.hidden);
            console.log('Writing fallback '+label+' native vs range delta '+error.toFixed(3)+' CSS px');
            return;
          }
          painted.push([label,+error.toFixed(3)]);
          assert.ok(error<=1,JSON.stringify(painted));
          return;
        }
        await delay(110);
      }
      assert.fail('Native caret not detected for '+label);
    } finally { await run("document.activeElement.style.removeProperty('caret-color')"); }
  }
  async function verify(label, visible=true) {
    const m = await run('await frame();await frame(); await Promise.all(cube.getAnimations().map(a=>a.finished));const late=performance.now()+350;while(!check().hidden&&Math.abs(check().dx??0)>=.1&&performance.now()<late)await frame();return check()'); // Words taken back glide, briefly
    assert.equal(m.hidden,!visible,label+' '+JSON.stringify(m));
    if (visible) {
      assert.deepEqual([m.w,m.h,m.color],[5,5,'rgba(0, 0, 0, 0)']);
      if (m.dx !== null) {
        assert.ok(Math.abs(m.dx)<0.1,label+' '+JSON.stringify(m));
        samples.push(Math.abs(m.dx));
      }
    } else assert.notEqual(m.color,'rgba(0, 0, 0, 0)');
  }
  try {
    window.setContentSize(960,680);
    window.focus();
    await delay(300);
    await run("document.querySelector('.entrance-skip')?.click();await frame();body.focus();");
    await verify('empty');
    await compareNative('empty');
    await replace(c,'title','Before the rain');
    await verify('title');
    await compareNative('title');
    await press('Enter');
    await c.insertText('The air smelled of cedar.');
    await verify('text');
    await compareNative('English');
    // Exercise an actual native focus change with CDP focus emulation off.
    const emulateFocus = enabled => c.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled });
    const focusState = () => run('await frame();return [document.hasFocus(),document.activeElement === body,offset(body)]');
    await emulateFocus(false);
    try {
      const before = await focusState();
      assert.deepEqual(before.slice(0, 2), [true, true]);
      window.hide();
      await verify('native window hidden', false);
      assert.equal((await focusState())[0], false);
      window.show();
      window.focus();
      assert.deepEqual(await focusState(), before);
      await verify('native focus restored');
    } finally {
      window.show();
      await emulateFocus(true);
    }
    for (const type of ['keyDown','keyUp']) c.sendInputEvent({type,keyCode:'F11'});
    await run("await frame();await frame()");
    assert.equal(await run("return room.hasAttribute('data-solitude')"),true);
    await verify('solitude');
    for (const type of ['keyDown','keyUp']) c.sendInputEvent({type,keyCode:'Escape'});
    for (const k of ['Home','End','ArrowLeft','Backspace','Delete']) {
      await press(k);
      await verify(k);
    }
    await press('z',2); await verify('undo');
    await press('y',2); await verify('redo');
    await press('ArrowLeft',2); await verify('word');
    await press('ArrowRight',8); await verify('selection',false);
    await press('ArrowRight');
    await run('body.blur()');
    await verify('blur',false);
    await run('body.focus()');
    await c.debugger.sendCommand('Input.imeSetComposition',{text:'é',selectionStart:1,selectionEnd:1});
    await verify('IME',false);
    await c.debugger.sendCommand('Input.insertText',{text:'é'});
    await verify('commit');
    await run("await appearance();await section('instrument');await click('.cursor-options button:nth-child(2)');");
    await verify('native',false);
    await run("await click('[aria-label=\"Reset cursor\"]');await appearance();");
    await verify('reset');
    await c.debugger.sendCommand('Emulation.setEmulatedMedia',{features:[{name:'forced-colors',value:'active'}]});
    await verify('forced colors',false);
    await media();
    await replace(c,'body','Café et café 🌙');
    await press('ArrowLeft'); await verify('emoji');
    await compareNative('emoji boundary');
    await press('ArrowLeft'); await verify('accent');
    await compareNative('French');
    await replace(c,'body','The river النهر');
    await verify('mixed end',false);
    await compareNative('mixed end',true);
    await replace(c,'body','عند المساء Polaris');
    await verify('RTL mixed end',false);
    await compareNative('RTL mixed end',true);
    await replace(c,'body','The river النهر');
    await run('move(body,10)');
    await verify('bidi split',false);
    await compareNative('bidi split',true);
    await replace(c,'body','عند المساء فتحت النافذة.');
    await run('move(body,6)'); await verify('Arabic');
    await compareNative('Arabic');
    await replace(c,'body','The last train had already left. '.repeat(6));
    const wrap = await run(`
      const n = body.firstChild, r = new Range();
      let y;
      for(let i=0;i<n.length;i++){
        r.setStart(n,i);r.setEnd(n,i+1);
        const top=r.getBoundingClientRect().top;
        if(y!==undefined && top>y+10){move(body,i);return i}
        y=top;
      }
    `);
    assert.ok(wrap>0);
    await verify('wrap',false);
    await press('ArrowRight'); await verify('after wrap');
    await compareNative('after wrap');
    await replace(c,'body','The fields were empty.\n\nOver the wall, the first leaves stirred.');
    await press('ArrowUp',2); await verify('paragraph');
    await run('move(body,23)'); await verify('blank');
    await compareNative('blank');
    const point=await run(`
      const r=new Range();r.setStart(body.firstChild,5);r.collapse(true);
      const rect=r.getBoundingClientRect();return {x:rect.x,y:rect.y+rect.height/2};
    `);
    for(const type of ['mousePressed','mouseReleased']) await c.debugger.sendCommand('Input.dispatchMouseEvent',{type,...point,button:'left',clickCount:1});
    await verify('mouse');
    await media('reduce');
    await c.insertText('A');
    assert.equal(await run('await frame();return cube.getAnimations().length;'),0);
    await replace(c,'body','Rain fell softly on the roof.\n\n'.repeat(60));
    await run('port.scrollTop=0;await frame()');
    await verify('scrolled out',false);
    await run('port.scrollTop=port.scrollHeight;await frame()');
    await verify('scrolled back');
    await replace(c,'body','I left the window open.\n\nThe wind turned a page in my notebook.');
    window.setContentSize(510,640);
    await verify('resize');
    window.setContentSize(960,680);
    await run("await appearance();await section('typography');await click('[aria-label=\"Increase text size\"]');");
    await verify('scale');
    await run("await click('[aria-label=\"Reset text size\"]');");
    for (const preset of ['manuscript','letter','novelist','philosopher']) {
      await run(`await section('typography');await click('[data-preset="${preset}"]');`);
      for (const name of ['parchment','forest','sepia','midnight']) {
        await run(`await section('atmosphere');await click('[data-swatch="${name}"]');await appearance();`);
        await verify(preset+' '+name);
        if (name==='midnight') await compareNative(preset);
        if (preset==='philosopher') await shot(name);
        await run('await appearance();');
      }
    }
    await run('await appearance();');
    await media();

    async function type(line,ms){
      for (const {segment} of new Intl.Segmenter().segment(line)){
        await c.insertText(segment);await delay(ms);
      }
    }
    if (dir) {
      await replace(c,'body','The house ');
      await recording(c,'writing',async()=>{
        await type('was quiet.',155);
        await delay(440);
        await type(' Outside, the first drops struck the glass.',46);
      });
      await recording(c,'wrapping',async()=>{
        await type(' I waited for the sound to reach the garden.',56);
        await press('Enter');await delay(260);await press('Enter');
        await type('A page turned.',90);
      });
      await recording(c,'navigation',async()=>{
        for(const [k,m] of [['Home'],['End'],['ArrowLeft',2],['ArrowUp',2],['ArrowUp'],['Home'],['ArrowRight',2],['ArrowRight',2],['End'],['ArrowLeft'],['ArrowLeft']]){
          await press(k,m);await delay(330);
        }
      });
      await replace(c,'body','The rain.');
      await recording(c,'languages',async()=>{
        await press('Enter');await press('Enter');
        await type('La pluie à Fès.',100);
        await press('Enter');await press('Enter');
        await type('صَوْتُ المَطَرِ في فاس.',145);
      });
    }
    await run(`await click('.room-star');await click('.writing-review-tools .review-link[aria-pressed]');`);
    await run('body.focus();move(body,24);');
    for (let i=1;i<=4;i++) {
      await run(`await click('.ember-studio button:nth-child(${i})');`);
      await verify('study '+i);
      await shot('study-'+i);
    }
    const choose = label => run(`[...document.querySelectorAll('.ember-studio button')].find(b=>b.textContent===${JSON.stringify(label)}).click();await frame();`);
    await choose('Adaptive');
    await replace(c,'body','A quiet room.');
    await verify('Signature');
    await compareNative('Signature');
    await run(`
      window.moves=[];
      const original=Element.prototype.animate;
      Element.prototype.animate=function(frames,opts){
        if (cube.contains(this)) moves.push([this.className,opts.duration,cube.getAnimations({subtree:true}).length]);
        return original.call(this,frames,opts);
      };
      window.restoreAnimation=()=>{ Element.prototype.animate=original; };
    `);
    for (const [mode,expected] of [['Immediate',[]],['Fixed',[65]],['Adaptive',[52]]]) {
      await choose(mode);
      await delay(180);
      await c.insertText('i');
      await verify(mode);
      assert.deepEqual(await run('return moves.splice(0).map(m=>m[1])'),expected);
    }
    for (const letter of 'quickly') await c.insertText(letter);
    await verify('rapid input');
    assert.ok(await run('return moves.splice(0).every(m=>m[2]===0)'));
    for(const [option,duration] of [['Precision',0],['Dissolve',105],['Literary Return',150]]) {
      await choose(option);
      // Begin every return from the same line, independent of arrow affinity.
      await replace(c,'body','A quiet room.');
      await verify(option+' origin');
      await run('moves.length=0');
      await press('Enter');
      await verify(option);
      assert.deepEqual(await run('return moves'),duration ? [['ember-light',duration,0]] : []);
      await c.insertText('a');
      await verify('interrupt '+option);
      assert.equal(await run('return cube.getAnimations({subtree:true}).length'),0);
      await run('moves.length=0');
      await press('ArrowUp');await press('ArrowDown');
      await run('await frame()');
      assert.deepEqual(await run('return moves'),[]);
    }
    await media('reduce');
    await replace(c,'body','A quiet room.');
    await verify('reduced origin');
    await press('Enter');await verify('reduced return');
    await c.insertText('v');await verify('reduced Signature');
    assert.deepEqual(await run('restoreAnimation();return moves'),[]);
    await media();
    console.log('Writing native pixel reference: '+JSON.stringify(painted));
    console.log('Writing ember: '+samples.length+' range samples, maximum horizontal error '+Math.max(...samples)+' CSS px, wrap fallback at '+wrap);
    await run(`[...document.querySelectorAll('.writing-review-tools button')].find(b => b.textContent === 'Caret diagnostic').click();`);
    await shot('diagnostic');
  } finally { await media(); }
}

module.exports={ verifyEmber };
