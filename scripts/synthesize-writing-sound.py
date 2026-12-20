"""Render the original Polaris writing-sound banks. Python standard library only."""
from array import array
from math import exp, pi, sin, sqrt
from pathlib import Path
from random import Random
import wave

RATE = 48000
SLOT = 5760
VARIATIONS = 5
DESTINATION = Path(__file__).resolve().parents[1] / "src/renderer/writing/sound/assets"
ACTIONS = ("character", "space", "deletion", "paragraph")
DURATIONS = {
    "manuscript": (58, 33, 44, 94),
    "ivory": (49, 28, 36, 79),
    "amber": (59, 33, 44, 96),
    "hush": (88, 62, 66, 108),
}
# Relative energy keeps space and deletion quiet while giving a new paragraph room to decay.
LEVELS = (0.027, 0.018, 0.020, 0.027)


def lowpass(current, sample, frequency):
    return current + (1 - exp(-2 * pi * frequency / RATE)) * (sample - current)


def contact(style, action, variation):
    rng = Random(72410 + 113 * action + 47 * variation + 1000 * list(DURATIONS).index(style))
    count = int((DURATIONS[style][action] + (variation - 2) * 2) * RATE / 1000)
    attack = (0.0026, 0.0016, 0.0021, 0.0042)[list(DURATIONS).index(style)]
    grain_fast = grain_slow = wood_fast = wood_slow = body = 0
    wood_pitch = (435, 320, 360, 302)[action] * rng.uniform(.88, 1.12)
    wood_decay = (0.009, 0.006, 0.008, 0.017)[action]
    overtones = (1, 1.76, 2.91)
    if style == "hush":  # A felted hammer on a low, well-damped bar
        wood_pitch = (248, 196, 220, 165)[action] * rng.uniform(.96, 1.04)
        wood_decay = (0.022, 0.015, 0.016, 0.030)[action]
        overtones = (1, 2.0, 3.01)
    output = []
    for index in range(count):
        t = index / RATE
        noise = rng.uniform(-1, 1)
        grain_fast = lowpass(grain_fast, noise, 3400 if style == "manuscript" else 2700)
        grain_slow = lowpass(grain_slow, noise, 770)
        wood_fast = lowpass(wood_fast, noise, 1650)
        wood_slow = lowpass(wood_slow, noise, 235)
        paper = (grain_fast - grain_slow) * exp(-t / (count / RATE * .40))
        # A few broad rubbing grains introduce texture without a repeating grid.
        if action in (2, 3) or style == "manuscript":
            paper *= .56 + .44 * sin(2 * pi * (31 + variation * 2) * t + .4) ** 2
        wood = sum((1 / (band + 1)**1.18) * sin(2 * pi * wood_pitch * ratio * t)
                   * exp(-t * (1 + band * .70) / wood_decay)
                   for band, ratio in enumerate(overtones))
        felt = (wood_fast - wood_slow) * exp(-t / .009)
        if style == "manuscript":
            hit = paper * .88 + felt * .11 + wood * .025
        elif style == "ivory":
            hit = wood * .39 + felt * .55 + paper * .085
        elif style == "hush":
            hit = wood * .62 + felt * .34 + paper * .03
        else:
            hit = wood * .21 + felt * .30 + paper * .54
        envelope = min(1, t / attack)**1.4 * min(1, (count - 1 - index) / (RATE * .009))**2
        body = lowpass(body, hit * envelope, 95)
        output.append(hit * envelope - body * envelope)

    # Approximate the ear's lower sensitivity to the low wood modes and match
    # event energy across the three collections before bounding source peaks.
    baseline = 0
    energy = 0
    for value in output:
        baseline = lowpass(baseline, value, 610)
        energy += (value - .72 * baseline)**2
    gain = min((.20 if style == "hush" else .29) / max(map(abs, output)), LEVELS[action] / sqrt(energy / (.105 * RATE)))
    return array("h", (round(32767 * gain * value) for value in output)) + array("h", [0]) * (SLOT - count)


for personality in DURATIONS:
    with wave.open(str(DESTINATION / f"{personality}.wav"), "wb") as bank:
        bank.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
        for action, _ in enumerate(ACTIONS):
            for variant in range(VARIATIONS):
                bank.writeframesraw(contact(personality, action, variant).tobytes())
