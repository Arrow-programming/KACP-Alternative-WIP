"""Generate CloverCode's original, bundled arcade effects using only the standard library."""

import math
import json
from pathlib import Path
import random
import struct
import wave


ROOT = Path(__file__).resolve().parents[1] / "src" / "assets" / "Sounds"
RATE = 22050


def tone(start, end, duration, volume=0.3, shape="square"):
    phase = 0
    samples = []
    for index in range(round(duration * RATE)):
        progress = index / (duration * RATE)
        frequency = start + (end - start) * progress
        phase += frequency / RATE
        if shape == "square":
            value = 1 if phase % 1 < 0.5 else -1
        else:
            value = math.sin(phase * math.tau)
        envelope = min(1, progress * duration / 0.005) * (1 - progress) ** 1.5
        samples.append(value * volume * envelope)
    return samples


def notes(frequencies, duration=0.09):
    return [sample for frequency in frequencies for sample in tone(frequency, frequency, duration)]


def noise(duration, seed, low=False):
    rng = random.Random(seed)
    previous = 0
    samples = []
    for index in range(round(duration * RATE)):
        value = rng.uniform(-1, 1)
        previous = previous * 0.85 + value * 0.15 if low else value
        samples.append(previous * 0.45 * (1 - index / (duration * RATE)) ** 2)
    return samples


def generate():
    sounds = {
        "retro/coin": notes([988, 1319], 0.1),
        "retro/jump1": tone(180, 850, 0.22),
        "retro/jump2": tone(260, 1200, 0.3, shape="sine"),
        "retro/laser1": tone(1600, 100, 0.18),
        "retro/laser2": tone(900, 60, 0.32),
        "retro/hit1": noise(0.13, 1),
        "retro/boom1": noise(0.6, 2, low=True),
        "retro/power-up": notes([262, 330, 392, 523, 659, 784], 0.07),
        "retro/game-over": notes([392, 330, 262, 196], 0.18),
        "rpg/coin-jingle": notes([784, 988, 1175, 1568], 0.08),
        "ui/click": tone(700, 450, 0.045, volume=0.2),
        "ui/confirm": notes([523, 659, 1047], 0.075),
        "retro/jump3": tone(120, 1500, 0.38),
        "retro/coin-double": notes([988, 1319, 988, 1568], 0.065),
        "retro/laser3": tone(2200, 180, 0.12, shape="sine"),
        "retro/hit2": tone(180, 40, 0.2) + noise(0.08, 3),
        "retro/boom2": noise(1.2, 4, low=True),
        "retro/checkpoint": notes([392, 523, 659, 784], 0.12),
        "retro/level-up": notes([262, 330, 392, 523, 659, 784, 1047], 0.13),
        "retro/victory": notes([523, 659, 784, 659, 784, 1047], 0.22),
        "retro/extra-life": notes([659, 784, 1319, 1047, 1568], 0.1),
        "retro/fall": tone(900, 45, 0.7),
        "retro/teleport": tone(150, 1600, 0.3) + tone(1600, 150, 0.3),
        "retro/alarm": notes([880, 440, 880, 440, 880, 440], 0.16),
        "rpg/magic-spell": notes([523, 784, 1047, 1568, 2093], 0.12),
        "rpg/door-open": tone(110, 220, 0.45, shape="sine"),
        "rpg/treasure": notes([523, 659, 784, 1047, 1319, 1568], 0.18),
        "ui/hover": tone(440, 660, 0.055, volume=0.15, shape="sine"),
        "ui/back": notes([659, 440], 0.08),
        "ui/error": notes([220, 165, 220, 165], 0.1),
    }
    durations = {}
    for name, samples in sounds.items():
        durations[name] = round(len(samples) / RATE, 4)
        path = ROOT / f"{name}.wav"
        path.parent.mkdir(parents=True, exist_ok=True)
        with wave.open(str(path), "wb") as output:
            output.setnchannels(1)
            output.setsampwidth(2)
            output.setframerate(RATE)
            output.writeframes(b"".join(struct.pack("<h", round(sample * 32767)) for sample in samples))
    (ROOT / "durations.json").write_text(json.dumps(durations, indent=2) + "\n")
    print(f"Generated {len(sounds)} original game sounds in {ROOT}")


if __name__ == "__main__":
    generate()