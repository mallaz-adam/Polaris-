"""Prepare the Silent Winter review layers from the supplied painting.

Run from the project root: python scripts/prepare-silent-winter.py
Needs Pillow and numpy. The original file is only read.
"""
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import numpy as np
from PIL import Image

spec = spec_from_file_location('valley', Path(__file__).with_name('prepare-valley-of-water.py'))
valley = module_from_spec(spec)
spec.loader.exec_module(valley)
blur, smooth, polygon, PAGES, OUTPUT = valley.blur, valley.smooth, valley.polygon, valley.PAGES, valley.OUTPUT

SOURCE = Path('Polaris - Start Here/Living Canvas/artworks/07-silent-winter/original.jpeg')
# Trunks, the laden fir and the fence stand in front of the farthest snow.
NEAR = [[(213, 185), (224, 250), (214, 290), (206, 365), (228, 365), (240, 290), (252, 215), (262, 120), (244, 120), (238, 200)],
        [(180, 372), (204, 372), (206, 606), (180, 606)], [(322, 440), (344, 440), (348, 612), (320, 612)],
        [(0, 490), (44, 484), (80, 506), (84, 560), (100, 660), (84, 740), (0, 740)],
        [(760, 180), (780, 180), (784, 420), (790, 608), (758, 608), (764, 420)],
        [(866, 90), (920, 90), (920, 330), (900, 330), (892, 190)],
        [(600, 590), (920, 612), (920, 630), (600, 606)]]


def main():
    picture = Image.open(SOURCE).convert('RGB')
    pixels = np.asarray(picture) / 255
    height, width, _ = pixels.shape
    light = pixels @ [.3, .59, .11]

    # How early each stroke dissolves. Pale sky and lit branches reach toward the page first.
    noise = np.random.default_rng(7).uniform(-1, 1, (height, width))
    wander, fine = blur(noise, 30), blur(noise[::-1], 7)
    relief = blur(light, 2) - blur(light, 24)
    need = 40 + wander / np.abs(wander).max() * 42 + fine / np.abs(fine).max() * 7 - relief * 70
    near = blur(polygon(picture.size, NEAR), 1)
    guide = np.dstack([np.clip(need, 0, 120) * 2, near * 255, np.zeros_like(near)])
    Image.fromarray(np.uint8(guide + .5), 'RGB').save(OUTPUT / 'winter-guide.webp', lossless=True, method=6)

    # The painter's ivory sky stays warm. Shadow and snow turn toward the silver and blue already in them.
    rows = np.arange(height)[:, None] / height
    warm = smooth(blur(pixels[..., 0] - pixels[..., 2], 3), .07, .2) * (1 - smooth(rows, .45, .62))
    cool = np.array([.91, .99, 1.13])
    graded = pixels * (cool * (1 - warm[..., None]) + np.array([1.04, 1, .92]) * warm[..., None])
    midnight = np.array(PAGES['midnight']) / 255
    # Snow is held well below the brightness of the words.
    night = midnight + np.clip(graded - .1, 0, 1) ** 1.12 * .84 * (1 - .34 * light[..., None]) * (1 - .2 * smooth(rows, .72, 1))[..., None]
    night += (warm * np.clip(light - .2, 0, 1))[..., None] * np.array([.34, .27, .13])
    parchment = np.array(PAGES['parchment']) / 255
    ink = np.array([.36, .39, .43]) * .6 + (graded * .7 + .16) * .4
    depth = (.62 * (1 - smooth(light, -.2, .66)))[..., None]
    wash = parchment * (1 - depth) + ink * depth
    for name, colors in (('midnight', night), ('parchment', wash)):
        Image.fromarray(np.uint8(np.clip(colors, 0, 1) * 255 + .5), 'RGB').save(OUTPUT / f'winter-{name}.webp', quality=90, method=6)


if __name__ == '__main__':
    main()
