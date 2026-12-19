"""Prepare the Eternal Night review layers from the supplied painting.

Run from the project root: python scripts/prepare-eternal-night.py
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

SOURCE = Path('Polaris - Start Here/Living Canvas/artworks/06-eternal-night/original.jpeg')
SKY = [(0, 0), (1000, 0), (1000, 380), (870, 380), (868, 366), (800, 366), (800, 384), (700, 386), (505, 386), (478, 360), (440, 372), (380, 350), (330, 350), (245, 350), (245, 250), (0, 250)]
# What stands in front of the sky. Finer twigs are found by their darkness.
BEFORE = [[(0, 236), (40, 238), (48, 258), (120, 250), (126, 228), (176, 222), (186, 160), (208, 144), (226, 150), (236, 190), (244, 260), (250, 470), (0, 470)],
          [(285, 170), (330, 140), (380, 92), (440, 88), (520, 118), (535, 190), (560, 205), (560, 245), (520, 235), (500, 262), (515, 310), (430, 360), (410, 520), (320, 520), (322, 320), (280, 290), (320, 220), (400, 250), (385, 200), (300, 215)],
          [(690, 150), (735, 70), (820, 40), (900, 40), (925, 0), (1000, 0), (1000, 480), (960, 380), (900, 375), (860, 350), (810, 300), (740, 345), (725, 300), (680, 300), (680, 272), (740, 222), (830, 225), (850, 190), (780, 195), (740, 180), (695, 180)]]
MOON = (588, 336)
LAKE = [(505, 411), (560, 407), (640, 404), (665, 416), (720, 420), (718, 440), (735, 462), (790, 474), (955, 476), (958, 520), (800, 545), (780, 575), (782, 597), (735, 600), (718, 575), (690, 580), (668, 600), (625, 596),
        (618, 572), (560, 562), (545, 545), (505, 542), (470, 530), (440, 520), (380, 515), (365, 498), (440, 480), (510, 476), (622, 474), (620, 466), (505, 460), (440, 446), (470, 430)]
POOL = [(0, 690), (150, 668), (300, 652), (420, 638), (620, 632), (740, 646), (780, 664), (790, 690), (660, 690), (560, 674), (500, 680), (470, 706), (430, 742), (0, 742)]
BOATS = [[(640, 402), (674, 402), (676, 456), (640, 456)], [(425, 468), (626, 466), (626, 478), (425, 480)], [(428, 494), (474, 494), (474, 540), (428, 540)]]


def main():
    picture = Image.open(SOURCE).convert('RGB')
    size = picture.size
    pixels = np.asarray(picture) / 255
    height, width, _ = pixels.shape
    light = pixels @ [.3, .59, .11]
    y, x = np.mgrid[:height, :width]

    # Cloud may pass only through the open upper sky: behind every leaf and stone, and clear of the moon and the horizon.
    ruin, *trees = BEFORE
    leaves = np.clip(blur((light < blur(light, 14) * .86).astype(float), 1) * 2.2, 0, 1)
    crowns = blur(polygon(size, trees), 5)
    sky = blur(polygon(size, [SKY]), 3) * (1 - np.clip(blur(polygon(size, [ruin]), 3) * 1.5, 0, 1)) * (1 - crowns * leaves)
    sky *= (1 - smooth(y, 215, 325)) * smooth(np.hypot(x - MOON[0], y - MOON[1]), 45, 130)

    # Light plays on the lake itself, strongest along the moon's reflection and gone before the shore.
    dark = np.clip(blur((light < .13).astype(float), 2) * 2, 0, 1)
    lake = polygon(size, [LAKE]) * (1 - dark) * (1 - np.clip(blur(polygon(size, BOATS), 2) * 1.6, 0, 1))
    inside = np.clip(blur(lake, 5) * 2 - 1, 0, 1)
    away = np.clip(y - 404, 0, None)
    path = np.exp(-((x - MOON[0]) / (15 + away * .2)) ** 2)
    pool = polygon(size, [POOL]) * (1 - dark) * np.exp(-((x - 600) / 42) ** 2 - ((y - 682) / 13) ** 2)
    water = inside * (.2 + .8 * path) + blur(pool, 2) * .8

    # How early each stroke dissolves. Moonlit cloud and leaf reach toward the page first.
    noise = np.random.default_rng(6).uniform(-1, 1, (height, width))
    wander, fine = blur(noise, 30), blur(noise[::-1], 7)
    relief = blur(light, 2) - blur(light, 24)
    need = 40 + wander / np.abs(wander).max() * 42 + fine / np.abs(fine).max() * 7 - relief * 70
    guide = np.dstack([np.clip(need, 0, 120) * 2, sky * 255, water * 255])
    Image.fromarray(np.uint8(np.clip(guide, 0, 255) + .5), 'RGB').save(OUTPUT / 'night-guide.webp', lossless=True, method=6)

    # A long ribbon of thin cloud that joins its own ends, broken up by the brushwork of the painted sky.
    across, down = np.meshgrid(np.fft.fftfreq(1000), np.fft.fftfreq(256))
    def wisps(seed, length, depth):
        shape = np.exp(-((across * length) ** 2 + (down * depth) ** 2))
        field = np.fft.ifft2(np.fft.fft2(np.random.default_rng(seed).normal(size=(256, 1000))) * shape).real
        return field / field.std()
    strokes = blur(light, 1) - blur(light, 16)
    strokes = np.tile(np.hstack([strokes[:86, 20:420], strokes[:86, 20:420][:, ::-1]]), (3, 2))[:256, :1000]
    fade = smooth(np.minimum(np.arange(1000), np.arange(1000)[::-1]), 0, 60)
    cloud = wisps(3, 130, 46) * .75 + wisps(4, 42, 17) * .4 + wisps(5, 15, 7) * .16 + np.clip(strokes / strokes.std(), -2, 2) * fade * .1
    cloud = smooth(cloud, -.15, 1.9) * (smooth(np.arange(256), 0, 60) * (1 - smooth(np.arange(256), 180, 256)))[:, None]
    ribbon = np.dstack([np.full_like(cloud, 255)] * 3 + [cloud * 255])
    Image.fromarray(np.uint8(ribbon + .5), 'RGBA').save(OUTPUT / 'night-clouds.webp', quality=80, method=6)

    # Moonlight keeps its old gold. Everything the moon does not reach settles into midnight blue.
    warm = smooth(blur(pixels[..., 0] - pixels[..., 2], 3), .07, .24) * smooth(blur(light, 8), .2, .42)
    graded = pixels * (np.array([.7, .94, 1.3]) * (1 - warm[..., None]) + np.array([.74, .725, .74]) * warm[..., None])
    midnight = np.array(PAGES['midnight']) / 255
    night = midnight + np.clip(graded - .055, 0, 1) ** 1.04 * .86 * (1 - .3 * light[..., None])
    # The moon itself is the one clear light, still quieter than the words.
    disc = 1 - smooth(np.hypot(x - MOON[0], y - MOON[1]), 12, 15)
    glow = np.exp(-(np.hypot(x - MOON[0], y - MOON[1]) / 46) ** 2)
    night += (disc * .13 + glow * .045)[..., None] * np.array([1, .96, .84])
    parchment = np.array(PAGES['parchment']) / 255
    ink = np.array([.3, .33, .42]) * .6 + (graded * .7 + .16) * .4
    depth = (.6 * (1 - smooth(light, -.12, .62)))[..., None]
    wash = parchment * (1 - depth) + ink * depth
    for name, colors in (('midnight', night), ('parchment', wash)):
        colors = np.pad(colors[4:-4, 5:-5], ((4, 4), (5, 5), (0, 0)), mode='edge')
        Image.fromarray(np.uint8(np.clip(colors, 0, 1) * 255 + .5), 'RGB').save(OUTPUT / f'night-{name}.webp', quality=90, method=6)


if __name__ == '__main__':
    main()
