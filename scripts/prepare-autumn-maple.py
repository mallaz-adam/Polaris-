"""Prepare the Autumn Maple review layers from the supplied painting.

Run from the project root: python scripts/prepare-autumn-maple.py
Needs Pillow and numpy. The original file is only read.
"""
from heapq import heappop, heappush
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
# How far the foliage holds back from the manuscript at each height. Branches near 720, 1000 and 1195 reach out.
INSET = [(580, 30), (650, 62), (715, 8), (790, 70), (870, 96), (935, 34), (1000, 0), (1050, 44), (1105, 84), (1150, 26), (1200, 0), (1290, 20)]
# Places judged by eye, where a twig looks stranded until its foliage is there: x, y, radius and the room to wait for.
HOLD = [(414, 262, 34, 560)]
# The ridge of the nearer mountain, in pixels of the mountain crop.
RIDGE = [(0, 315), (235, 268), (265, 250), (305, 217), (340, 185), (385, 160), (425, 150), (460, 135), (485, 117), (515, 120), (535, 140), (570, 145)]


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


def divide(paint, alpha, wood):
    """Divide the painted tree into single leaves and lengths of branch, along the artist's dark outlines."""
    height, width = alpha.shape
    light = blur(paint @ [.3, .59, .11], 1)
    down, across = np.gradient(light)
    cost = np.hypot(down, across) * 6 + (light.max() - light) * .6
    center = blur(light * alpha, 3)
    label = np.zeros((height, width), dtype=np.int32)
    heap, count = [], 0
    for top in range(0, height, 15):
        for left in range(0, width, 15):
            for kind in (False, True):
                cell = np.where((wood[top:top + 15, left:left + 15] == kind) & (alpha[top:top + 15, left:left + 15] > .5), center[top:top + 15, left:left + 15], -1)
                if cell.max() < 0 or (cell >= 0).sum() < 12:
                    continue
                y, x = np.unravel_index(cell.argmax(), cell.shape)
                count += 1
                label[top + y, left + x] = count
                heappush(heap, (0., top + int(y), left + int(x)))
    for crossing in (False, True):
        # A second pass lets small marks of the other kind join whatever they touch.
        if crossing:
            heap = [(0., int(y), int(x)) for y, x in np.argwhere(label > 0)]
        while heap:
            spent, y, x = heappop(heap)
            for v, u in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= v < height and 0 <= u < width and not label[v, u] and alpha[v, u] > .004 and (crossing or wood[v, u] == wood[y, x]):
                    label[v, u] = label[y, x]
                    heappush(heap, (max(spent, cost[v, u]), v, u))
    return label, count


def reach_map(paint, alpha):
    """For every mark, the margin it needs before it may appear.

    A leaf is kept or left out whole, and only if the branch that carries it is kept too. The edge of
    the tree is therefore always a silhouette the artist painted, at any window width.
    """
    height, width = alpha.shape
    y, x = np.mgrid[0:height, 0:width]
    wood = (paint[..., 0] - paint[..., 2] < .24) & (alpha > .3)
    label, count = divide(paint, alpha, wood)
    marks = label > 0
    flat = label[marks]
    size = np.maximum(np.bincount(flat, minlength=count + 1), 1)
    solid = marks & (alpha > .12)
    extent = np.zeros(count + 1)
    np.maximum.at(extent, label[solid], x[solid])
    cx = np.bincount(flat, x[marks], count + 1) / size
    cy = np.bincount(flat, y[marks], count + 1) / size
    share = np.bincount(flat, wood[marks], count + 1) / size
    inset = np.interp(cy + TREE[1], *zip(*INSET)) + np.random.default_rng(7).uniform(0, 30, count + 1)
    need = extent + inset * (1 - .72 * (share > .5))
    for hx, hy, radius, wait in HOLD:
        need = np.where((np.hypot(cx - hx, cy - hy) < radius) & (np.arange(count + 1) > 0), np.maximum(need, wait), need)
    # Walk outward from the trunk. A mark needs at least as much room as everything that connects it.
    links = [set() for _ in range(count + 1)]
    for a, b in ((label[:-1], label[1:]), (label[:, :-1], label[:, 1:]), (label[:-3], label[3:]), (label[:, :-3], label[:, 3:])):
        joined = (a != b) & (a > 0) & (b > 0)
        for i, j in np.unique(np.stack([a[joined], b[joined]], 1), axis=0):
            links[i].add(int(j))
            links[j].add(int(i))
    reach = np.full(count + 1, np.inf)
    heap = [(0., int(i)) for i in np.unique(label[560:640, 225:330]) if i]
    while heap:
        value, i = heappop(heap)
        if value >= reach[i]:
            continue
        reach[i] = value
        for j in links[i]:
            if max(value, need[j]) < reach[j]:
                heappush(heap, (max(value, need[j]), j))
    found = np.flatnonzero(np.isfinite(reach))
    for i in np.flatnonzero(~np.isfinite(reach))[1:]:
        near = found[np.hypot(cx[found] - cx[i], cy[found] - cy[i]).argmin()]
        # A loose length of twig waits until the foliage around it is certain to be there.
        reach[i] = max(need[i], reach[near] + (90 if share[i] > .5 else 0))
    reach[0] = 1020
    room = reach[label]
    soft = np.full((height, width), 8.)  # A leaf is whole or absent, never half erased
    # Grass and earth thin out like a dry brush: pale strokes first, dark blades last.
    tone = blur(alpha * (1 - paint @ [.3, .59, .11]), 1)
    rough = blur(np.random.default_rng(3).uniform(-1, 1, (height, width)), 14)
    ground = smooth(y + TREE[1], 1262, 1318) * smooth(np.abs(x - 285), 20, 95)
    sway = rough / np.abs(rough).max() * 46
    room = room * (1 - ground) + (x + 24 + sway - tone * 60) * ground
    soft = soft * (1 - ground) + 150 * ground
    return np.clip(room, 0, 1020), soft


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
    room, soft = reach_map(paint[crop], alpha[crop])
    guide = np.dstack([room / 4, soft / 2, np.zeros_like(room)])
    Image.fromarray(np.uint8(guide + .5), 'RGB').save(OUTPUT / 'tree-reach.webp', lossless=True, method=6)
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
    # Two distances, divided along the nearer ridge, so mist can lie between them.
    rows, columns = strength.shape
    tone = blur((pixels[crop] @ [.3, .59, .11]), 2)
    fall = np.abs(np.gradient(tone, axis=0))
    line = np.interp(np.arange(columns), *zip(*RIDGE))
    for column in range(250, columns):
        low = int(line[column]) - 13
        line[column] = low + fall[low:low + 27, column].argmax()
    padded = np.pad(line, 4, mode='edge')
    line = np.median(np.stack([padded[i:i + columns] for i in range(9)]), 0)
    near = smooth(np.mgrid[0:rows, 0:columns][0] - line[None, :], -2.5, 1.5)
    ink = np.clip((pixels[crop] - (1 - strength[..., None]) * paper[crop]) / solid, 0, 1)
    shade = (pixels[crop] @ [.3, .59, .11])[..., None]
    night = np.array([.315, .345, .365]) * (.72 + .42 * shade)
    for name, part in (('far', 1 - near), ('near', near)):
        save(f'{name}-parchment.webp', ink, strength * part * .86)
        save(f'{name}-midnight.webp', night, strength * part * .62)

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


if __name__ == '__main__':
    main()
