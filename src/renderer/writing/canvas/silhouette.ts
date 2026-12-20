import { forget } from './pictures';
import { cell, groundAt, specimens, treeOrigin, treeSize } from './maple';

/** A leaf tip with open paper beneath it. Covered tips let go on the far side of the branches. */
export type Tip = { x: number; y: number; behind: boolean; open: number };
export type Silhouette = { canvas: HTMLCanvasElement; tips: Tip[] };
export type Guide = { room: Uint16Array; soft: Uint8Array };

const spread = (n: number, seed: number) => {
  const v = Math.sin(n * 12.9898 + seed * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

function read(source: CanvasImageSource, width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext('2d', { willReadFrequently: true })!;
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(source, 0, 0, width, height);
  return { canvas, pen, pixels: pen.getImageData(0, 0, width, height) };
}

export function readGuide(image: ImageBitmap): Guide {
  const { canvas, pixels: { data } } = read(image, image.width, image.height);
  forget(canvas, image);
  const room = new Uint16Array(data.length / 4);
  const soft = new Uint8Array(room.length);
  for (let i = 0; i < room.length; i++) {
    room[i] = data[i * 4]! * 4;
    soft[i] = Math.max(1, data[i * 4 + 1]!);
  }
  return { room, soft };
}

/**
 * Prunes the tree to the room it has, leaf by leaf. The guide says how much margin each painted
 * leaf needs, and nothing is kept without the branch that carries it. Where foliage had to stop,
 * the painting's own loose leaves finish the outline.
 */
export function prune(tree: ImageBitmap, leaves: HTMLCanvasElement, guide: Guide, limit: number): Silhouette {
  // The guide is measured in the painting's own pixels. The picture may be finer.
  const width = treeSize.width;
  const height = treeSize.height;
  const fine = tree.width / width;
  const { pen: coarse, pixels } = read(tree, width, height);
  const { data } = pixels;
  const painted = new Uint8Array(width * height);
  const kept = new Uint8Array(width * height);
  const share = new ImageData(width, height);
  for (let i = 0; i < kept.length; i++) {
    // Leaves and wood are whole or absent. Only the ground thins gradually.
    // The guide ignores the faintest rim of a leaf, so nothing past the limit is kept either.
    const soft = guide.soft[i]! * 2;
    const t = i % width > limit ? 0 : soft < 20 ? Number(limit >= guide.room[i]!) : Math.min(1, Math.max(0, (limit - guide.room[i]!) / soft));
    painted[i] = data[i * 4 + 3]!;
    share.data[i * 4 + 3] = 255 * t * t * (3 - 2 * t);
    kept[i] = data[i * 4 + 3] = painted[i]! * t * t * (3 - 2 * t);
  }
  coarse.putImageData(share, 0, 0);
  const canvas = document.createElement('canvas');
  canvas.width = tree.width;
  canvas.height = tree.height;
  // Drawn from once for each window size, so it stays out of graphics memory.
  const pen = canvas.getContext('2d', { willReadFrequently: true })!;
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(tree, 0, 0);
  pen.globalCompositeOperation = 'destination-in';
  pen.drawImage(coarse.canvas, 0, 0, canvas.width, canvas.height);
  pen.globalCompositeOperation = 'source-over';
  const leafCell = leaves.height;

  // Finish the cut: whole leaves, turned outward and matched to the color they grow from.
  const taken: [number, number][] = [];
  const reach = 8;
  for (let y = 12; y < 680; y += 3) {
    for (let x = 12; x < Math.min(width - 12, limit - 15); x += 3) {
      const i = y * width + x;
      if (kept[i]! < 150) continue;
      let outX = 0;
      let outY = 0;
      for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1], [.7, .7], [.7, -.7], [-.7, .7], [-.7, -.7]] as const) {
        const j = (y + Math.round(v * reach)) * width + x + Math.round(u * reach);
        if (painted[j]! > 150 && kept[j]! < 60) { outX += u; outY += v; }
      }
      if (!outX && !outY) continue;
      const red = data[i * 4]!;
      const wood = red - data[i * 4 + 2]! < 62;
      const gap = wood ? 15 : 9.5;
      if (taken.some(([a, b]) => Math.hypot(a - x, b - y) < gap)) continue;
      taken.push([x, y]);
      if (wood && spread(i, 1) < .35) continue;
      const choices = data[i * 4 + 1]! / Math.max(1, red) > .43 ? specimens.orange : specimens.red;
      const specimen = choices[Math.floor(spread(i, 2) * choices.length)]!;
      const size = .46 + spread(i, 3) * .16;
      const turn = Math.atan2(outY, outX) + (spread(i, 4) - .5) * 1.5;
      const angle = turn + spread(i, 5) * .8;
      const face = .72 + spread(i, 6) * .28;
      // Its width as turned, so no point of it crosses into the manuscript's space.
      const half = size * (cell / 2) * (Math.abs(Math.cos(angle)) + face * Math.abs(Math.sin(angle))) + 1;
      pen.setTransform(size * fine, 0, 0, size * fine, Math.min(x + Math.cos(turn) * 4, limit - half) * fine, (y + Math.sin(turn) * 4) * fine);
      pen.rotate(angle);
      pen.scale(1, face);
      pen.drawImage(leaves, specimen * leafCell, 0, leafCell, leafCell, -cell / 2, -cell / 2, cell, cell);
    }
  }
  pen.setTransform(1, 0, 0, 1, 0, 0);

  const small = read(canvas, width, height);
  forget(coarse.canvas, small.canvas);
  return { canvas, tips: findTips(small.pixels.data, width) };
}

function findTips(data: Uint8ClampedArray, width: number) {
  const height = data.length / 4 / width;
  const at = (x: number, y: number) => x < 0 || x >= width || y < 0 || y >= height ? 0 : data[(Math.round(y) * width + Math.round(x)) * 4 + 3]!;
  const found: Tip[] = [];
  for (let y = 60; y < 640; y += 2) {
    for (let x = 24; x < width - 14; x += 2) {
      if (at(x, y) < 200 || at(x, y - 3) < 160) continue;
      const i = ((y - 3) * width + x) * 4;
      if (data[i]! - data[i + 2]! < 62) continue; // Bare wood carries no leaf
      if ([-9, 0, 9].some((u) => [6, 14, 25].some((v) => at(x + u, y + v) > 40))) continue;
      if ((at(x - 6, y - 10) > 120 ? 1 : 0) + (at(x, y - 14) > 120 ? 1 : 0) + (at(x + 6, y - 10) > 120 ? 1 : 0) < 2) continue;
      // How much of the way down is bare paper, where a leaf can be seen?
      const ground = groundAt(x + treeOrigin.x) - treeOrigin.y;
      let clear = 0;
      let count = 0;
      for (let v = y + 24; v < ground - 8; v += 8) for (const u of [-14, 0, 14]) { count++; if (at(x + u, v) < 60) clear++; }
      if (count) found.push({ x, y, behind: false, open: clear / count });
    }
  }
  found.sort((a, b) => b.open - a.open);
  const tips: Tip[] = [];
  for (const { x, y, open } of found) {
    const tip = { x: x + treeOrigin.x, y: y - 2 + treeOrigin.y, behind: open < .62, open };
    if (tips.every((other) => Math.hypot(other.x - tip.x, other.y - tip.y) > 46)) tips.push(tip);
    if (tips.length === 18) break;
  }
  return tips;
}
