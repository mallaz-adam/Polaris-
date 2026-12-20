"""Build the sharp color layers and the gallery pictures of every painting.

Run from the project root, after the five prepare scripts: python scripts/restore-paintings.py
Needs Pillow and numpy. Each artwork folder holds `original.jpeg`, as supplied, and `sharp.jpg`:
the same painting at a higher resolution. The masks stay in the original's pixels, so a place in
a painting has the same numbers in every file.
"""
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
HERE = Path(__file__).parent
ART = Path('Polaris - Start Here/Living Canvas/artworks')
OUTPUT = Path('src/renderer/writing/canvas/assets')
MIDNIGHT = np.array([26, 27, 25]) / 255
PARCHMENT = np.array([234, 227, 212]) / 255


def module(name):
    spec = spec_from_file_location(name.replace('-', '_'), HERE / f'prepare-{name}.py')
    found = module_from_spec(spec)
    spec.loader.exec_module(found)
    return found


maple = module('autumn-maple')
polygon = module('valley-of-water').polygon
smooth = maple.smooth


def blur(channel, radius):
    return maple.blur(channel, max(1, round(radius)))


def sharp(folder, scale):
    """The sharp painting at `scale` times the original's size, with the original's coordinates."""
    size = Image.open(ART / folder / 'original.jpeg').size
    picture = Image.open(ART / folder / 'sharp.jpg').convert('RGB').resize((round(size[0] * scale), round(size[1] * scale)), Image.LANCZOS)
    pixels = np.asarray(picture, dtype=np.float32) / 255
    y, x = np.mgrid[:pixels.shape[0], :pixels.shape[1]] / scale
    return pixels, pixels @ np.array([.3, .59, .11], dtype=np.float32), x, y


def richer(pixels, light, amount):
    return np.clip(light[..., None] + (pixels - light[..., None]) * amount, 0, 1)


def night_on_page(graded, light, floor, gain, hold):
    """The painting's darkness is the page's own, and its light stays below the words."""
    return MIDNIGHT + np.clip(graded - floor, 0, 1) ** 1.04 * gain * (1 - hold * light[..., None])


def day_on_page(graded, strength, lift=.62):
    """On pale paper it becomes a watercolor: its light is the paper itself, and its color soaks in."""
    tone = np.clip(graded, 0, 1) ** lift * 1.2
    tone = richer(tone, tone @ np.array([.3, .59, .11]), 1.55)
    return PARCHMENT * (1 - strength + strength * np.clip(tone, 0, 1))


def save(name, midnight, parchment, trim):
    for tone, colors in (('midnight', midnight), ('parchment', parchment)):
        # The photographed frame can show at the very edge, so the edge repeats the paint beside it.
        colors = np.pad(colors[trim:-trim, trim:-trim], ((trim, trim), (trim, trim), (0, 0)), mode='edge')
        Image.fromarray(np.uint8(np.clip(colors, 0, 1) * 255 + .5), 'RGB').save(OUTPUT / f'{name}-{tone}.webp', quality=88, method=6)


def city():
    scale = 2.5
    pixels, light, x, y = sharp('03-london-nocturne', scale)
    # The green of the old varnish quietens into weathered bronze and teal. Gaslight keeps its gold.
    gold = smooth(blur(pixels[..., 0] - pixels[..., 1], scale), .03, .16)[..., None]
    calm = richer(pixels, light, .6)
    graded = calm * np.array([.94, .95, .95]) * (1 - gold) + richer(pixels, light, 1) * np.array([1.04, .92, .76]) * gold
    white = smooth(light, .88, .99)[..., None]
    graded = graded * (1 - white) + np.array([.98, .95, .82]) * white
    night = night_on_page(graded, light, .06, 1.02, .34)
    disc = np.hypot(x - 405, y - 210)
    night += ((1 - smooth(disc, 7.5, 10.5)) * .14 + np.exp(-(disc / 60) ** 2) * .03)[..., None] * np.array([1, .97, .85])
    save('city', night, day_on_page(graded, .74), 10)


def valley():
    scale = 2.19
    pixels, light, *_ = sharp('14-valley-of-water', scale)
    graded = richer(pixels, light, 1.12)
    save('valley', night_on_page(graded, light, .06, 1.0, .24), day_on_page(graded, .74, .56), 14)


def night():
    scale = 2.5
    pixels, light, x, y = sharp('06-eternal-night', scale)
    # Moonlight keeps its old gold. Everything the moon does not reach settles into midnight blue.
    warm = (smooth(blur(pixels[..., 0] - pixels[..., 2], 3 * scale), .07, .24) * smooth(blur(light, 8 * scale), .2, .42))[..., None]
    graded = pixels * (np.array([.74, .95, 1.3]) * (1 - warm) + np.array([.82, .78, .76]) * warm)
    colors = night_on_page(graded, light, .045, 1.04, .3)
    disc = np.hypot(x - 588, y - 336)
    colors += ((1 - smooth(disc, 12, 15)) * .13 + np.exp(-(disc / 46) ** 2) * .045)[..., None] * np.array([1, .96, .84])
    save('night', colors, day_on_page(graded, .7, .52), 12)


def winter():
    scale = 2.5
    pixels, light, x, y = sharp('07-silent-winter', scale)
    rows = y / y.max()
    # The painter's ivory sky stays warm. Shadow and snow turn toward the silver and blue already in them.
    warm = smooth(blur(pixels[..., 0] - pixels[..., 2], 3 * scale), .07, .2) * (1 - smooth(rows, .45, .62))
    graded = pixels * (np.array([.91, .99, 1.13]) * (1 - warm[..., None]) + np.array([1.06, 1, .9]) * warm[..., None])
    # Snow is held well below the brightness of the words.
    colors = MIDNIGHT + (night_on_page(graded, light, .08, .98, .36) - MIDNIGHT) * (1 - .2 * smooth(rows, .72, 1))[..., None]
    colors += (warm * np.clip(light - .2, 0, 1))[..., None] * np.array([.36, .28, .13])
    save('winter', colors, day_on_page(graded, .74, .56), 2)


def autumn():
    """Tree, leaves, mountains and seal, cut from the sharp picture along the masks of the small one."""
    scale = 2
    original = np.asarray(Image.open(ART / '11-maple-in-the-wind' / 'original.jpeg').convert('RGB'), dtype=np.float64) / 255
    pixels, _, x, y = sharp('11-maple-in-the-wind', scale)
    pixels = pixels.astype(np.float64)
    height, width = pixels.shape[:2]
    enlarge = lambda image: np.asarray(Image.fromarray(np.float32(image)).resize((width, height), Image.BICUBIC), dtype=np.float64)
    paper = np.dstack([enlarge(channel) for channel in np.moveaxis(maple.paper_model(original), 2, 0)])
    red = smooth(pixels[..., 0] - pixels[..., 2] - (paper[..., 0] - paper[..., 2]), .02, .12)

    def crop(box):
        left, top, right, bottom = (value * scale for value in box)
        return np.s_[top:bottom, left:right]

    def put(name, paint, alpha):
        maple.save(name, paint, alpha)

    paint, alpha = maple.lift(pixels, paper, .075, .30)
    region = maple.window((height, width), [value * scale for value in maple.TREE], 26 * scale)
    for cx, cy in maple.LEAVES:
        region = region * (1 - smooth(34 - np.hypot(x - cx, y - cy), 0, 8))
    dark = smooth(paper.mean(2) - pixels.mean(2), .16, .34)
    mist = smooth(760 - y, 0, 60) * smooth(x - 560, 0, 60)
    alpha = alpha * region * (1 - mist * (1 - np.maximum(red, dark)))
    alpha *= smooth(blur(alpha, 9 * scale), .02, .07) * (1 - smooth(y, 1415, 1492))
    tree = crop(maple.TREE)
    put('tree-parchment.webp', paint[tree], alpha[tree])
    ground = smooth(y, 1285, 1330)[tree]
    rim = .35 + .65 * smooth(blur(alpha[tree], scale), .45, .92)[..., None]
    put('tree-midnight.webp', maple.dusk(paint[tree]) * 1.08 * rim * (1 - .22 * ground[..., None]), smooth(alpha[tree], .22, 1) * (1 - .30 * ground))

    for name, tone in (('parchment', lambda value: value), ('midnight', lambda value: maple.dusk(value) * 1.08)):
        leaf_paint, leaf_alpha = maple.lift(pixels, paper, .13, .34)
        cell = maple.CELL * scale
        sheet = np.zeros((cell, cell * len(maple.LEAVES), 4))
        for index, (cx, cy) in enumerate(maple.LEAVES):
            box = crop((cx - maple.CELL // 2, cy - maple.CELL // 2, cx + maple.CELL // 2, cy + maple.CELL // 2))
            sheet[:, index * cell:(index + 1) * cell] = np.dstack([tone(leaf_paint[box]), leaf_alpha[box] * maple.window((cell, cell), (0, 0, cell, cell), 3 * scale)])
        sheet[..., 3] *= smooth(blur(sheet[..., 3], 3 * scale), .02, .10)
        put(f'leaves-{name}.webp', sheet[..., :3], sheet[..., 3])

    seal_paint, seal_alpha = maple.lift(pixels, paper, .10, .34)
    seal = crop(maple.SEAL)
    put('seal-parchment.webp', seal_paint[seal], seal_alpha[seal])
    put('seal-midnight.webp', maple.dusk(seal_paint[seal]) * .9, seal_alpha[seal] * .8)


def pools():
    """Every part of the open water, so a ring can cross it and pass behind boats, banks and trees."""
    lake, river = module('eternal-night'), module('forgotten-city')
    for name, folder, shape, boats, dark in (('night', '06-eternal-night', lake.LAKE, lake.BOATS, .13), ('city', '03-london-nocturne', river.RIVER, river.BOATS, 0)):
        picture = Image.open(ART / folder / 'original.jpeg').convert('RGB')
        light = np.asarray(picture) / 255 @ [.3, .59, .11]
        solid = np.clip(blur((light < dark).astype(float), 2) * 2, 0, 1)
        water = polygon(picture.size, [shape]) * (1 - solid) * (1 - np.clip(blur(polygon(picture.size, boats), 2) * 1.6, 0, 1))
        water = np.clip(blur(water, 3) * 1.6 - .5, 0, 1)
        Image.fromarray(np.uint8(water * 255 + .5), 'L').convert('RGB').save(OUTPUT / f'{name}-pool.webp', quality=80, method=6)


def gallery():
    """Small pictures in the painting's own colors, for choosing a scene."""
    for name, folder, (left, top, right) in (
        ('autumn', '11-maple-in-the-wind', (.02, .375, .98)), ('valley', '14-valley-of-water', (.0, .12, 1)),
        ('winter', '07-silent-winter', (.02, .34, 1)), ('night', '06-eternal-night', (.02, .2, 1)), ('city', '03-london-nocturne', (.24, .13, .98))):
        picture = Image.open(ART / folder / 'sharp.jpg').convert('RGB')
        width = (right - left) * picture.width
        high = min(top * picture.height, picture.height - width * .64)
        box = (left * picture.width, high, right * picture.width, high + width * .64)
        picture.resize((440, 282), Image.LANCZOS, box).save(OUTPUT / f'gallery-{name}.webp', quality=86, method=6)



def covers():
    """Large pictures above finished pieces, in the painting's own colors."""
    for name, folder, (left, top, right, bottom), width in (
        ('autumn', '11-maple-in-the-wind', (0, .1, 1, 1), 1600), ('valley', '14-valley-of-water', (0, .08, 1, .88), 2368),
        ('winter', '07-silent-winter', (0, .3, 1, .95), 2400), ('night', '06-eternal-night', (0, 0, 1, .95), 2400), ('city', '03-london-nocturne', (0, 0, 1, 1), 2400)):
        picture = Image.open(ART / folder / 'sharp.jpg').convert('RGB')
        box = (left * picture.width, top * picture.height, right * picture.width, bottom * picture.height)
        size = (width, round(width * (box[3] - box[1]) / (box[2] - box[0])))
        picture.resize(size, Image.LANCZOS, box).save(OUTPUT / f'cover-{name}.webp', quality=86, method=6)


if __name__ == '__main__':
    for build in (city, valley, night, winter, autumn, pools, gallery, covers):
        build()
        print('built', build.__name__)
