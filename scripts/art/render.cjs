// Renders one layer of a scene: npx electron scripts/art/render.cjs <scene> <layer> <tone> <width> <samples> <out.raw> [x y w h in scene units]
const { app, BrowserWindow } = require('electron');
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const jobs = JSON.parse(process.argv[2]); // [{ scene, layer, tone, pass, width, samples, out }]
// Direct3D takes many minutes to compile a world this size. OpenGL takes seconds.
app.commandLine.appendSwitch('use-angle', process.env.ANGLE ?? 'gl');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('disable-gpu-watchdog');
app.setPath('userData', join(require('node:os').tmpdir(), 'polaris-art'));

async function draw({ source, layer, tone, pass = 0, width, samples }) {
  const height = Math.round(width * 1000 / 1800);
  const tile = 128;
  const started = performance.now();
  // Every layer of a scene is drawn by the same program.
  if (globalThis.world?.source !== source) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = tile;
    const gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true, premultipliedAlpha: false });
    const compile = (type, text) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      return shader;
    };
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, '#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0,1);}'));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, source));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'link');
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    globalThis.world = { source, gl, program };
  }
  const { gl, program } = globalThis.world;
  const compiled = performance.now() - started;
  const at = (name) => gl.getUniformLocation(program, name);
  gl.uniform1i(at('uLayer'), layer);
  gl.uniform1i(at('uTone'), tone);
  gl.uniform1i(at('uPass'), pass);
  gl.uniform1f(at('uScale'), width / 1800);
  const sums = new Float32Array(width * height * 4);
  const part = new Uint8Array(tile * tile * 4);
  const grid = Math.ceil(Math.sqrt(samples));
  for (let y = 0; y < height; y += tile) for (let x = 0; x < width; x += tile) for (let s = 0; s < samples; s++) {
    gl.uniform3f(at('uOrigin'), x, y, height);
    gl.uniform2f(at('uJitter'), (s % grid + .5) / grid, (Math.floor(s / grid) + .5) / grid);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.readPixels(0, 0, tile, tile, gl.RGBA, gl.UNSIGNED_BYTE, part);
    for (let j = 0; j < Math.min(tile, height - y); j++) for (let i = 0; i < Math.min(tile, width - x); i++) {
      const from = (j * tile + i) * 4, to = ((y + j) * width + x + i) * 4, alpha = part[from + 3] / 255;
      for (let c = 0; c < 3; c++) sums[to + c] += part[from + c] * alpha;
      sums[to + 3] += alpha;
    }
  }
  const pixels = new Uint8Array(sums.length);
  for (let i = 0; i < sums.length; i += 4) {
    const alpha = sums[i + 3];
    if (alpha) for (let c = 0; c < 3; c++) pixels[i + c] = Math.round(sums[i + c] / alpha);
    pixels[i + 3] = Math.round(alpha / samples * 255);
  }
  let text = '';
  for (let i = 0; i < pixels.length; i += 32768) text += String.fromCharCode(...pixels.subarray(i, i + 32768));
  return [btoa(text), height, compiled];
}

app.whenReady().then(async () => {
  const window = new BrowserWindow({ show: false, webPreferences: { backgroundThrottling: false } });
  await window.loadURL('data:text/html,<title>art</title>');
  const common = readFileSync(join(__dirname, 'common.glsl'), 'utf8');
  for (const { scene, out, ...job } of jobs) {
    const source = common + readFileSync(join(__dirname, `${scene}.glsl`), 'utf8');
    const began = Date.now();
    const [data, height, compiled] = await window.webContents.executeJavaScript(`(${draw})(${JSON.stringify({ source, ...job })})`);
    writeFileSync(out, Buffer.from(data, 'base64'));
    console.log(`${scene} layer ${job.layer} tone ${job.tone} pass ${job.pass ?? 0}: ${job.width}x${height} in ${((Date.now() - began) / 1000).toFixed(1)} s, of which ${(compiled / 1000).toFixed(1)} s to compile`);
  }
  app.exit(0);
}).catch((error) => { console.error(String(error.message ?? error).slice(0, 3000)); app.exit(1); });
