"""Prepare the Autumn Maple review layers from the supplied painting.

Run from the project root: python scripts/prepare-autumn-maple.py
Needs Pillow and numpy. The original file is only read.
"""
from pathlib import Path
import numpy as np
from PIL import Image

SOURCE = Path('Polaris - Start Here/Living Canvas/artworks/11-maple-in-the-wind/original.jpeg')
OUTPUT = Path('src/renderer/writing/canvas/assets')
# Centers of the leaves the artist painted in the air.
LEAVES = [(749, 201), (661, 340), (367, 430), (220, 629), (822, 735), (869, 1030), (237, 1185), (727, 1215), (570, 1262)]
TREE = (40, 580, 840, 1500)
MOUNTAINS = (430, 385, 1000, 700)
SEAL = (872, 1318, 950, 1432)
PAPER = (14, 30, 334, 590)  # Bare paper, with nothing painted on it
CELL = 52


def smooth(value, low, high):
    t = np.clip((value - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def blur(channel, radius):
    """Three box passes, which come close to a Gaussian."""
    data = np.asarray(channel, dtype=np.float64)
    size = 2 * radius + 1
    for _ in range(3):
        for axis in (0, 1):
            pad = [(0, 0), (0, 0)]
            pad[axis] = (radius + 1, radius)
            total = np.cumsum(np.pad(data, pad, mode='edge'), axis=axis)
            length = total.shape[axis]
            data = (np.take(total, np.arange(size, length), axis) - np.take(total, np.arange(length - size), axis)) / size
    return data


def paper_model(pixels):
    """Fit the aged paper with a smooth surface, ignoring everything painted on it."""
    height, width, _ = pixels.shape

    def terms(x, y):
        u, v = x.ravel() / width * 2 - 1, y.ravel() / height * 2 - 1
        return np.stack([np.ones_like(u), u, v, u * u, u * v, v * v, u ** 3, u * u * v, u * v * v, v ** 3], -1)

    y, x = np.mgrid[0:height:4, 0:width:4]
    sample = pixels[::4, ::4].reshape(-1, 3)
    basis = terms(x, y)
    keep = sample.min(1) > .55
    for _ in range(12):
        fit, *_ = np.linalg.lstsq(basis[keep], sample[keep], rcond=None)
        keep = np.abs(sample - basis @ fit).max(1) < .045
    y, x = np.mgrid[0:height, 0:width]
    return np.clip(terms(x, y) @ fit, 0, 1).reshape(height, width, 3)


def lift(pixels, paper, low, high):
    """Separate paint from paper, so an edge pixel keeps only its paint color."""
    # Paint only ever darkens paper. The photograph's pale sharpening halo is not paint.
    distance = np.sqrt((np.clip((paper - pixels) * [1, 1, .7], 0, 1) ** 2).sum(2))
    alpha = smooth(distance, low, high)
    paint = np.clip((pixels - (1 - alpha[..., None]) * paper) / np.maximum(alpha[..., None], .12), 0, 1)
    # A thin edge has too little paint to judge its color, so it borrows from the solid paint beside it.
    weight = alpha ** 4 + 1e-5
    total = blur(weight, 2)
    near = np.dstack([blur(paint[..., i] * weight, 2) / total for i in range(3)])
    trust = smooth(alpha, .55, .95)[..., None]
    return paint * trust + near * (1 - trust), alpha


def window(shape, box, feather):
    y, x = np.mgrid[0:shape[0], 0:shape[1]]
    left, top, right, bottom = box
    return smooth(np.minimum.reduce([x - left, right - x, y - top, bottom - y]), 0, feather)


def save(name, paint, alpha):
    data = np.dstack([paint, alpha])
    Image.fromarray(np.uint8(np.clip(data, 0, 1) * 255 + .5), 'RGBA').save(OUTPUT / name, quality=90, method=6)


def dusk(paint):
    """Autumn at Dusk: keep each brushmark's relation to its neighbours, under less light."""
    light = (paint @ [.3, .59, .11])[..., None]
    muted = light + (paint - light) * .74
    leaf = muted * [.70, .52, .42] + [.032, .013, .012]
    # Bark keeps a little reflected light, so the trunk does not vanish into the page.
    bark = muted * [.60, .56, .50] + [.075, .070, .062]
    warm = smooth(np.clip(paint[..., 0] - paint[..., 2], 0, 1)[..., None], .12, .42)
    return leaf * warm + bark * (1 - warm)


def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    pixels = np.asarray(Image.open(SOURCE).convert('RGB'), dtype=np.float64) / 255
    paper = paper_model(pixels)
    height, width = pixels.shape[:2]
    y, x = np.mgrid[0:height, 0:width]
    red = smooth(pixels[..., 0] - pixels[..., 2] - (paper[..., 0] - paper[..., 2]), .02, .12)

    # Tree, trunk and ground. Airborne leaves and mountain mist are left out.
    paint, alpha = lift(pixels, paper, .075, .30)
    region = window((height, width), TREE, 26)
    for cx, cy in LEAVES:
        region = region * (1 - smooth(34 - np.hypot(x - cx, y - cy), 0, 8))
    dark = smooth(paper.mean(2) - pixels.mean(2), .16, .34)
    mist = smooth(760 - y, 0, 60) * smooth(x - 560, 0, 60)
    alpha = alpha * region * (1 - mist * (1 - np.maximum(red, dark)))
    # Cracks and dust in the old paper are isolated. Leaves and grass are not.
    alpha *= smooth(blur(alpha, 9), .02, .07)
    # The ground dissolves before the edge of the sheet.
    alpha *= 1 - smooth(y, 1415, 1492)
    left, top, right, bottom = TREE
    crop = np.s_[top:bottom, left:right]
    save('tree-parchment.webp', paint[crop], alpha[crop])
    ground = smooth(y, 1285, 1330)[crop]
    # Edge pixels are invisible on paper but glow on a dark page, so dusk keeps fewer of them and shades the rest.
    rim = .35 + .65 * smooth(blur(alpha[crop], 1), .45, .92)[..., None]
    save('tree-midnight.webp', dusk(paint[crop]) * rim * (1 - .22 * ground[..., None]), smooth(alpha[crop], .22, 1) * (1 - .30 * ground))

    # Mountains: an ink wash, taken from how far it darkens the paper. The treetop is not part of it.
    left, top, right, bottom = MOUNTAINS
    crop = np.s_[top:bottom, left:right]
    wash = np.clip((paper - pixels)[..., 0], 0, 1)
    strength = smooth((wash + (wash - blur(wash, 3)) * .2)[crop], .035, .42)
    strength *= window(strength.shape, (-200, -200, strength.shape[1] + 400, strength.shape[0]), 130)
    strength *= 1 - (1 - smooth(x[crop], 590, 660)) * smooth(y[crop], 560, 592)
    strength *= 1 - red[crop] * (x[crop] < 720) * (y[crop] > 560)
    strength = np.minimum(strength, blur(strength, 9) * 2.2)  # Lone specks of dust have nothing around them
    solid = np.maximum(strength[..., None], .2)
    save('mountains-parchment.webp', np.clip((pixels[crop] - (1 - strength[..., None]) * paper[crop]) / solid, 0, 1), strength * .86)
    shade = (pixels[crop] @ [.3, .59, .11])[..., None]
    save('mountains-midnight.webp', np.array([.315, .345, .365]) * (.72 + .42 * shade), strength * .62)

    # Leaves share one sheet, each centered in its own cell.
    leaf_paint, leaf_alpha = lift(pixels, paper, .13, .34)
    for name, tone in (('parchment', lambda value: value), ('midnight', dusk)):
        sheet = np.zeros((CELL, CELL * len(LEAVES), 4))
        for index, (cx, cy) in enumerate(LEAVES):
            box = np.s_[cy - CELL // 2:cy + CELL // 2, cx - CELL // 2:cx + CELL // 2]
            cell = np.s_[:, index * CELL:(index + 1) * CELL]
            sheet[cell] = np.dstack([tone(leaf_paint[box]), leaf_alpha[box] * window((CELL, CELL), (0, 0, CELL, CELL), 3)])
        sheet[..., 3] *= smooth(blur(sheet[..., 3], 3), .02, .10)
        save(f'leaves-{name}.webp', sheet[..., :3], sheet[..., 3])

    left, top, right, bottom = SEAL
    crop = np.s_[top:bottom, left:right]
    seal_paint, seal_alpha = lift(pixels, paper, .10, .34)
    save('seal-parchment.webp', seal_paint[crop], seal_alpha[crop])
    save('seal-midnight.webp', dusk(seal_paint[crop]) * .9, seal_alpha[crop] * .8)

    # Paper grain only: the fine relief, without its color and broad shading, made to tile.
    left, top, right, bottom = PAPER
    patch = pixels[top:bottom, left:right].mean(2)
    relief = patch - blur(patch, 9)
    # Strong marks are softened most, since an eye finds a repeat by its boldest crack.
    relief = np.tanh(relief / .03) * .03
    rows, columns = patch.shape
    v, u = np.mgrid[0:rows, 0:columns]
    ramp = smooth(np.minimum.reduce([u, v, columns - 1 - u, rows - 1 - v]), 0, 60)
    relief = relief * ramp + np.roll(relief, (rows // 2, columns // 2), (0, 1)) * (1 - ramp)
    for name, gain in (('parchment', 5.5), ('midnight', 3.2)):
        tone = np.where(relief[..., None] < 0, [.36, .25, .12], [1, .97, .88])
        save(f'paper-{name}.webp', tone, np.clip(np.abs(relief) * gain, 0, .5))


main()
