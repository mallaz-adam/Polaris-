"""Prepare the Valley of Water review layers from the supplied painting.

Run from the project root: python scripts/prepare-valley-of-water.py
Needs Pillow and numpy. The original file is only read.
"""
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

spec = spec_from_file_location('maple', Path(__file__).with_name('prepare-autumn-maple.py'))
maple = module_from_spec(spec)
spec.loader.exec_module(maple)
blur, smooth = maple.blur, maple.smooth

SOURCE = Path('Polaris - Start Here/Living Canvas/artworks/14-valley-of-water/original.jpeg')
OUTPUT = Path('src/renderer/writing/canvas/assets')
PAGES = {'midnight': (26, 27, 25), 'parchment': (234, 227, 212)}
# The lake's outline. Trees and stones standing in front of it are found by their color.
LAKE = [(106, 614), (200, 611), (272, 607), (330, 603), (470, 597), (600, 592), (720, 591), (838, 597), (846, 634),
        (800, 641), (722, 646), (700, 662), (640, 676), (560, 682), (470, 682), (440, 690), (350, 686), (318, 676),
        (288, 667), (250, 661), (196, 660), (178, 652), (196, 642), (190, 637), (112, 635)]
FALLS = [[(149, 206), (148.6, 232), (149, 250), (150.4, 264), (153.4, 277), (159, 293), (162.5, 307), (166, 318), (172, 333), (178.4, 350), (183.4, 361), (187, 370), (190, 378)],
         [(851, 342), (847.5, 347.5), (843.3, 370), (841.7, 390), (839, 400), (838, 420), (837.5, 437), (837, 453), (836.7, 464)]]
# Where mist may lie: behind the near cliffs and in front of the distant ridges.
HAZE = [[(70, 70), (400, 70), (430, 170), (300, 215), (235, 320), (205, 372), (170, 325), (118, 205), (88, 150)],
        [(600, 205), (1040, 200), (1030, 246), (935, 296), (842, 332), (765, 372), (700, 350)]]


def polygon(size, shapes):
    mask = Image.new('L', (size[0] * 4, size[1] * 4))
    for shape in shapes:
        ImageDraw.Draw(mask).polygon([(x * 4, y * 4) for x, y in shape], fill=255)
    return np.asarray(mask.resize(size, Image.BOX)) / 255


def main():
    picture = Image.open(SOURCE).convert('RGB')
    size = picture.size
    pixels = np.asarray(picture) / 255
    height, width, _ = pixels.shape
    light = pixels @ [.3, .59, .11]

    lake = polygon(size, [LAKE])
    # Foliage and stone are darker than the water around them and never blue.
    dark = smooth(.34 - blur(light, 1), 0, .07) * smooth(.035 - (blur(pixels[..., 2], 1) - blur(pixels[..., 0], 1)), 0, .03)
    solid = np.clip(blur((dark > .35).astype(float), 1) * 2.2, 0, 1)
    lake = blur(lake * (1 - solid), 1) * (1 - solid)
    streams = Image.new('L', (width * 4, height * 4))
    for path in FALLS:
        ImageDraw.Draw(streams).line([(x * 4, y * 4) for x, y in path], fill=255, width=34, joint='curve')
    water = np.maximum(lake, np.asarray(streams.resize(size, Image.BOX)) / 255)

    # How early each stroke dissolves. Lit rock and cloud reach toward the page, crevices give way first.
    noise = np.random.default_rng(14).uniform(-1, 1, (height, width))
    wander = blur(noise, 30)
    fine = blur(noise[::-1], 7)
    relief = blur(light, 2) - blur(light, 24)
    need = 42 + wander / np.abs(wander).max() * 46 + fine / np.abs(fine).max() * 7 - relief * 85
    haze = blur(polygon(size, HAZE), 9)
    guide = np.dstack([np.clip(need, 0, 120) * 2, haze * 255, water * 255])
    Image.fromarray(np.uint8(guide + .5), 'RGB').save(OUTPUT / 'valley-guide.webp', lossless=True, method=6)

    midnight = np.array(PAGES['midnight']) / 255
    # The painting's own darkness becomes the color of the page, and its light is held just below the words.
    night = midnight + np.clip(pixels - .075, 0, 1) ** 1.06 * .86 * (1 - .22 * light[..., None])
    parchment = np.array(PAGES['parchment']) / 255
    # On pale paper it becomes a thin umber wash: the light of the painting is the paper itself.
    ink = np.array([.43, .37, .31]) * .6 + (pixels * .7 + .16) * .4
    depth = (.6 * (1 - smooth(light, -.22, .62)))[..., None]
    wash = parchment * (1 - depth) + ink * depth
    for name, colors in (('midnight', night), ('parchment', wash)):
        # The photographed frame shows at the very edge, so the edge repeats the paint beside it.
        colors = np.pad(colors[6:-4, 6:-6], ((6, 4), (6, 6), (0, 0)), mode='edge')
        Image.fromarray(np.uint8(np.clip(colors, 0, 1) * 255 + .5), 'RGB').save(OUTPUT / f'valley-{name}.webp', quality=90, method=6)


if __name__ == '__main__':
    main()
