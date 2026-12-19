"""Prepare the Forgotten City review layers from the supplied painting.

Run from the project root: python scripts/prepare-forgotten-city.py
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

SOURCE = Path('Polaris - Start Here/Living Canvas/artworks/03-london-nocturne/original.jpeg')
MOON = (405, 210)
# Everything built, up to its outline against the sky.
CITY = [[(0, 392), (60, 392), (165, 398), (185, 386), (298, 392), (302, 422), (690, 430), (690, 480), (0, 480)],
        [(680, 356), (700, 352), (706, 322), (762, 320), (768, 352), (776, 326), (786, 350), (800, 345), (812, 272), (824, 254), (834, 272), (846, 345), (850, 262), (872, 232), (880, 214), (886, 244), (902, 244), (912, 206), (930, 152), (946, 206), (960, 248), (960, 480), (680, 480)]]
RIVER = [(0, 470), (700, 470), (726, 462), (786, 486), (822, 512), (812, 542), (730, 588), (624, 674), (552, 712), (0, 712)]
BOATS = [[(150, 472), (382, 472), (382, 504), (150, 504)], [(652, 456), (738, 456), (738, 476), (652, 476)]]


def main():
    picture = Image.open(SOURCE).convert('RGB')
    size = picture.size
    pixels = np.asarray(picture) / 255
    height, width, _ = pixels.shape
    light = pixels @ [.3, .59, .11]
    y, x = np.mgrid[:height, :width]

    # Mist hangs low in the open sky: behind every roof and tower, clear of the moon, and gone before the bare trees.
    built = np.clip(blur(polygon(size, CITY), 4) * 2.4, 0, 1)
    mist = (1 - built) * smooth(y, 225, 340) * (1 - smooth(y, 400, 432)) * (1 - smooth(x, 930, 955))
    mist *= smooth(np.hypot(x - MOON[0], y - MOON[1]), 45, 110)

    # Light wakes only on the moon's path and in the painted reflections of the lamps. The rest of the river lies still.
    river = np.clip(blur(polygon(size, [RIVER]), 4) * 2 - 1, 0, 1) * (1 - np.clip(blur(polygon(size, BOATS), 3) * 2, 0, 1))
    away = np.clip(y - 470, 0, None)
    path = np.exp(-((x - 418) / (9 + away * .05)) ** 2) * (1 - smooth(y, 600, 700))
    amber = smooth(blur(pixels[..., 0] - pixels[..., 1], 1) - blur(pixels[..., 0] - pixels[..., 1], 12), .006, .04)
    lamps = np.clip(blur(amber, 1) * 1.3, 0, 1) * smooth(light, .2, .4) * (1 - smooth(y, 540, 600))
    water = river * np.maximum(path, lamps * .8)

    # How early each stroke dissolves. Moonlit cloud reaches toward the page first.
    noise = np.random.default_rng(8).uniform(-1, 1, (height, width))
    wander, fine = blur(noise, 30), blur(noise[::-1], 7)
    relief = blur(light, 2) - blur(light, 24)
    need = 40 + wander / np.abs(wander).max() * 42 + fine / np.abs(fine).max() * 7 - relief * 70
    guide = np.dstack([np.clip(need, 0, 120) * 2, mist * 255, water * 255])
    Image.fromarray(np.uint8(np.clip(guide, 0, 255) + .5), 'RGB').save(OUTPUT / 'city-guide.webp', lossless=True, method=6)

    # The green of the old varnish quietens into weathered bronze. Gaslight keeps its gold.
    gold = smooth(blur(pixels[..., 0] - pixels[..., 1], 1), .03, .16)[..., None]
    calm = light[..., None] * .42 + pixels * .58
    graded = calm * np.array([1, .95, .9]) * (1 - gold) + (light[..., None] * .15 + pixels * .85) * np.array([1, .9, .78]) * gold
    # White paint is the moon and the gas lamps, and both lean to cream.
    white = smooth(light, .88, .99)[..., None]
    graded = graded * (1 - white) + np.array([.98, .95, .82]) * white
    midnight = np.array(PAGES['midnight']) / 255
    night = midnight + np.clip(graded - .06, 0, 1) ** 1.12 * .92 * (1 - .36 * light[..., None])
    # The moon stays a clear disc, still quieter than the words.
    night += ((1 - smooth(np.hypot(x - MOON[0], y - MOON[1]), 7.5, 10.5)) * .12)[..., None] * np.array([1, .97, .85])
    parchment = np.array(PAGES['parchment']) / 255
    ink = np.array([.36, .33, .26]) * .6 + (graded * .7 + .16) * .4
    depth = (.68 * (1 - smooth(light, -.1, .86)))[..., None]
    wash = parchment * (1 - depth) + ink * depth
    for name, colors in (('midnight', night), ('parchment', wash)):
        colors = np.pad(colors[4:-4, 4:-4], ((4, 4), (4, 4), (0, 0)), mode='edge')
        Image.fromarray(np.uint8(np.clip(colors, 0, 1) * 255 + .5), 'RGB').save(OUTPUT / f'city-{name}.webp', quality=90, method=6)


if __name__ == '__main__':
    main()
