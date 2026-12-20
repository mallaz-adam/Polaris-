/** The northern sky as a long exposure sees it: every star draws an arc, and only Polaris keeps its place. */
const count = 230;
const exposure = .66; // Radians the sky turns while the shutter is open
const center = .45; // The height of the pole, where the engraving stands

const ease = (t: number) => { const c = Math.min(1, Math.max(0, t)); return c * c * c * (c * (c * 6 - 15) + 10); };
const chance = (n: number, of: number) => { const v = Math.sin(n * 127.1 + of * 311.7) * 43758.5453; return v - Math.floor(v); };

// The same sky every evening. Squared distances spread the stars evenly.
const stars = Array.from({ length: count }, (_, n) => ({
  far: Math.sqrt(.02 + .98 * chance(n, 1)), turn: chance(n, 2) * Math.PI * 2, bright: .22 + .78 * chance(n, 3) ** 2.4,
  wide: .55 + 1.15 * chance(n, 4) ** 3, tint: chance(n, 5), wait: chance(n, 6) * .1,
}));
const night = ['214 226 245', '240 232 214', '236 196 138'];
const ink = ['112 84 48', '96 78 58', '150 104 44'];

/** Draws the sky at one moment of the opening, from 0 to 1. */
export function drawTrails(canvas: HTMLCanvasElement, progress: number, paper: boolean) {
  const ratio = Math.min(devicePixelRatio || 1, 2);
  const { clientWidth: width, clientHeight: height } = canvas;
  const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)];
  if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
  const pen = canvas.getContext('2d')!;
  pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  pen.clearRect(0, 0, width, height);
  if (progress >= .95) return;
  const [x, y] = [width / 2, height * center];
  const reach = Math.hypot(width / 2, height * (1 - center));
  const plate = Math.min(width * .42, height * .52, 320);
  const colors = paper ? ink : night;
  const head = exposure * ease((progress - .05) / .62);
  const tail = exposure * ease((progress - .5) / .4); // When the page comes, each trail gathers back into its star
  const leaving = 1 - ease((progress - .74) / .2);
  pen.lineCap = 'round';
  for (const { far, turn, bright, wide, tint, wait } of stars) {
    const radius = far * reach;
    // The engraving and the name keep a quiet sky around them.
    const clear = ease((radius - plate * .62) / (plate * .62));
    const light = bright * clear * leaving * ease((progress - wait) / .12) * (paper ? .62 : .8);
    if (light < .012) continue;
    pen.lineWidth = wide;
    const from = turn - tail;
    const length = Math.max(.0004, head - tail);
    // Faint where the exposure began, bright at the star itself.
    for (let part = 0; part < 3; part++) {
      pen.strokeStyle = `rgb(${colors[tint > .86 ? 2 : tint > .5 ? 1 : 0]} / ${light * (.28 + .36 * part)})`;
      pen.beginPath();
      pen.arc(x, y, radius, from - length * part / 3, from - length * (part + 1) / 3, true);
      pen.stroke();
    }
  }
}
