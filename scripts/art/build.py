"""Makes the pictures of Eternal Night and The Forgotten City from the two worlds written in this folder.

Nothing here comes from a photograph or a painting: every stone, tree and light is computed from night.glsl and
city.glsl. Each world is drawn in four depths, so that weather and light can pass between them in the app.
Run from the project folder, after npm ci: python scripts/art/build.py [night|city]. It needs Pillow and NumPy.
"""
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / 'src/renderer/writing/canvas/assets'
ELECTRON = ROOT / 'node_modules/electron/dist/electron.exe'
WIDTH = 2400  # Pixels for 1800 scene units
TONES = ('midnight', 'parchment')


def render(jobs, folder):
    for index, job in enumerate(jobs):
        job['out'] = str(Path(folder) / f'{index}.raw')
    done = subprocess.run([str(ELECTRON), 'scripts/art/render.cjs', json.dumps(jobs)], cwd=ROOT, capture_output=True, text=True, timeout=900)
    if done.returncode:
        raise SystemExit(done.stderr[-2000:])
    pictures = []
    for job in jobs:
        high = round(job['width'] * 1000 / 1800)
        pictures.append(np.fromfile(job['out'], np.uint8).reshape(high, job['width'], 4).astype(np.float32) / 255)
        os.remove(job['out'])
    return pictures


def over(back, front):
    """One picture laid over another. Both keep straight, not premultiplied, color."""
    a, b = front[..., 3:], back[..., 3:]
    alpha = a + b * (1 - a)
    color = (front[..., :3] * a + back[..., :3] * b * (1 - a)) / np.maximum(alpha, 1e-4)
    return np.dstack([color, alpha])


def save(name, picture, quality=84):
    data = np.uint8(np.clip(picture, 0, 1) * 255 + .5)
    opaque = data.shape[2] == 3 or data[..., 3].min() == 255
    Image.fromarray(data[..., :3] if opaque else data).save(OUTPUT / f'{name}.webp', quality=quality, method=6, alpha_quality=92)


def bleed(picture):
    """Gives the clear parts the color beside them, so no dark line appears along an edge when it is scaled."""
    image = Image.fromarray(np.uint8(np.dstack([picture[..., :3] * picture[..., 3:], picture[..., 3:]]) * 255 + .5), 'RGBA')
    soft = np.asarray(image.filter(ImageFilter.GaussianBlur(5)), np.float32) / 255
    near = soft[..., :3] / np.maximum(soft[..., 3:], 1 / 255)
    keep = picture[..., 3:] > .02
    return np.dstack([np.where(keep, picture[..., :3], np.clip(near, 0, 1)), picture[..., 3]])


def parts(mask):
    """Every separate light in a picture of them, as boxes."""
    seen, found = np.zeros(mask.shape, bool), []
    for y, x in zip(*np.nonzero(mask)):
        if seen[y, x]:
            continue
        stack, box = [(y, x)], [x, y, x, y]
        seen[y, x] = True
        count = 0
        while stack:
            j, i = stack.pop()
            count += 1
            box = [min(box[0], i), min(box[1], j), max(box[2], i), max(box[3], j)]
            for b, a in ((j + 1, i), (j - 1, i), (j, i + 1), (j, i - 1), (j + 2, i), (j - 2, i), (j, i + 2), (j, i - 2)):
                if 0 <= b < mask.shape[0] and 0 <= a < mask.shape[1] and mask[b, a] and not seen[b, a]:
                    seen[b, a] = True
                    stack.append((b, a))
        found.append((*box, count))
    return found


def scene(name, groups, folder):
    layers = [8, 0, 1, 2, 3]
    for tone, tone_name in enumerate(TONES):
        drawn = dict(zip(layers, render([dict(scene=name, layer=layer, tone=tone, width=WIDTH, samples=9) for layer in layers], folder)))
        whole = None
        for part, members in groups.items():
            picture = drawn[members[0]]
            for member in members[1:]:
                picture = over(picture, drawn[member])
            whole = picture if whole is None else over(whole, picture)
            save(f'{name}-{part}-{tone_name}', picture if part == 'back' else bleed(picture))
        if tone == 0:
            dark = (drawn, whole)
    return dark


def lights(name, folder):
    """The windows of the city: their shapes, and where each one is."""
    shapes, places = np.zeros((round(WIDTH * 1000 / 1800), WIDTH), np.float32), []
    for layer, mask in zip((1, 2, 3), render([{'scene': name, 'layer': layer, 'tone': 0, 'pass': 1, 'width': WIDTH, 'samples': 4} for layer in (1, 2, 3)], folder)):
        # Whatever stands in front of a window hides it
        shapes = np.where(mask[..., 3] > .5, 0, shapes) + mask[..., 0] * mask[..., 3]
        scale = 1800 / WIDTH
        for left, top, right, bottom, count in parts(mask[..., 0] * mask[..., 3] > .12):
            if count > (90 if layer > 1 else 26):
                places.append([layer, *(round(float(v) * scale, 1) for v in (left - 2, top - 2, right - left + 5, bottom - top + 5))])
    warm = np.array([1, .70, .34], np.float32)
    save(f'{name}-lights', np.dstack([np.broadcast_to(warm, (*shapes.shape, 3)), np.clip(shapes, 0, 1)]), 80)
    rows = ',\n  '.join(', '.join(json.dumps(p) for p in places[i:i + 6]) for i in range(0, len(places), 6))
    (OUTPUT.parent / 'cityLights.ts').write_text(
        '// Written by scripts/art/build.py: every window of the city as [depth, left, top, width, height] in scene units.\n'
        f'export const cityLights: readonly (readonly [number, number, number, number, number])[] = [\n  {rows},\n];\n', encoding='utf8', newline='\n')
    return shapes, places


def mist():
    """One long bank of mist whose ends meet."""
    high, wide = 256, 1024
    random = np.random.default_rng(7)
    total = np.zeros((high, wide), np.float32)
    for octave in range(6):
        cells = (3 * 2 ** octave, 4 * 2 ** octave)
        grid = random.random(cells, np.float32)
        grid = np.concatenate([grid, grid[:, :1]], 1)
        grid = np.concatenate([grid, grid[:1]], 0)
        y, x = np.linspace(0, cells[0], high, endpoint=False), np.linspace(0, cells[1], wide, endpoint=False)
        j, i = y.astype(int), x.astype(int)
        v, u = (y - j)[:, None], (x - i)[None]
        u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v)
        total += .5 ** octave * ((grid[j][:, i] * (1 - u) + grid[j][:, i + 1] * u) * (1 - v) + (grid[j + 1][:, i] * (1 - u) + grid[j + 1][:, i + 1] * u) * v)
    total = np.clip((total / total.max() - .42) * 2.3, 0, 1)
    band = np.sin(np.linspace(0, np.pi, high))[:, None] ** 1.6
    save('mist', np.dstack([np.ones((high, wide, 3), np.float32), total * band]), 70)


def pictures(name, whole, small):
    """The large picture above a finished piece, and the small one for choosing the scene."""
    image = Image.fromarray(np.uint8(np.clip(whole[..., :3], 0, 1) * 255 + .5))
    image.save(OUTPUT / f'cover-{name}.webp', quality=88, method=6)
    left, top, right = (round(v * WIDTH / 1800) for v in small)
    image.resize((440, 282), Image.LANCZOS, (left, top, right, top + (right - left) * .64)).save(OUTPUT / f'gallery-{name}.webp', quality=88, method=6)


def night(folder):
    drawn, _ = scene('night', {'back': [8], 'mid': [0, 1], 'near': [2], 'front': [3]}, folder)
    curtain, back = render([dict(scene='night', layer=7, tone=0, width=1200, samples=4), {'scene': 'night', 'layer': 8, 'tone': 0, 'pass': 2, 'width': WIDTH, 'samples': 9}], folder)
    save('night-aurora', bleed(curtain[:447]), 82)  # Down to the horizon
    for layer in (0, 1, 2, 3):
        back = over(back, drawn[layer])
    pictures('night', back, (740, 120, 1800))


def city(folder):
    _, whole = scene('city', {'back': [8, 0], 'mid': [1], 'near': [2], 'front': [3]}, folder)
    shapes, places = lights('city', folder)
    # In the large picture about a third of the windows are awake
    awake = np.zeros(shapes.shape, np.float32)
    for n, (_, left, top, wide, high) in enumerate(places):
        if n * 7 % 10 < 3:
            box = [round(v * WIDTH / 1800) for v in (top, top + high, left, left + wide)]
            awake[max(0, box[0]):box[1], max(0, box[2]):box[3]] = 1
    glow = np.clip(shapes, 0, 1) * awake
    halo = np.asarray(Image.fromarray(np.uint8(glow * 255)).filter(ImageFilter.GaussianBlur(26)), np.float32) / 255
    warm = np.array([1, .64, .28], np.float32)
    lit = 1 - (1 - whole[..., :3]) * (1 - warm * np.clip(glow * .92 + halo * .8, 0, 1)[..., None])
    pictures('city', np.dstack([lit, whole[..., 3]]), (0, 130, 1000))


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as folder:
        mist()
        for build in (night, city):
            if len(sys.argv) < 2 or sys.argv[1] == build.__name__:
                build(folder)
                print('built', build.__name__)
