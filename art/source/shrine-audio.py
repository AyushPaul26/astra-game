"""Original combat, footstep, bell, whisper and signal sounds for ASTRA.
Run from the game root with Python 3 and numpy. No recordings are used.
Writes signed mono PCM16LE inside a classic script, so the sounds load under file URLs.
"""
import base64, json
from pathlib import Path
import numpy as np

rate = 24000
rng = np.random.default_rng(43)
bank = {}


def secs(length): return np.arange(round(rate * length)) / rate


def ring(t, start, hz, decay, gain=1., attack=.0008, sweep=0.):
    """One struck mode. Sweep is the pitch drop in Hz at the strike."""
    x = (t - start).clip(0)
    phase = 2 * np.pi * (hz * x + sweep * .03 * (1 - np.exp(-x / .03)))
    return np.sin(phase) * np.exp(-x / decay) * (1 - np.exp(-x / attack)) * (t >= start) * gain


def air(t, low, high, seed=None):
    """Noise with soft band edges, unit level."""
    r = rng if seed is None else np.random.default_rng(seed)
    f = np.fft.rfftfreq(len(t), 1 / rate) + 1e-6
    shape = 1 / (1 + (low / f) ** 4) / (1 + (f / high) ** 4)
    y = np.fft.irfft(np.fft.rfft(r.normal(size=len(t))) * shape, n=len(t))
    return y / y.std()


def puff(t, start, attack, decay):
    x = (t - start).clip(0)
    return (1 - np.exp(-x / attack)) * np.exp(-x / decay) * (t >= start)


def swell(t, middle, width): return np.exp(-.5 * ((t - middle) / width) ** 2)


def sweep(t, points):
    """Noise through a moving band. points: (time, centre Hz, width Hz, gain)."""
    size, hop = 512, 128
    y, window = np.zeros(len(t) + size), np.hanning(size)
    f = np.fft.rfftfreq(size, 1 / rate)
    at, mid, wide, gain = np.array(points, float).T
    for i in range(0, len(t), hop):
        now = i / rate
        m, w, g = (np.interp(now, at, row) for row in (mid, wide, gain))
        block = np.fft.rfft(rng.normal(size=size)) * np.exp(-.5 * ((f - m) / w) ** 2) * g
        y[i:i + size] += np.fft.irfft(block) * window
    return y[:len(t)] / 4


def save(name, y, peak=.92):
    fade = min(len(y), round(.03 * rate))
    y = y - y.mean()
    y[-fade:] *= np.linspace(1, 0, fade)
    bank.setdefault(name, []).append(y / np.abs(y).max() * peak)


# --- Footsteps. Several takes each, so a walk does not repeat one sample.
for take in range(4):
    r = rng.uniform(.93, 1.08)
    t = secs(.34)
    y = ring(t, 0, 96 * r, .05, 1, .002, 70)
    for hz, d, g in ((212, .045, .55), (338, .034, .42), (521, .021, .24), (790, .012, .12)):
        y += ring(t, .001, hz * r * rng.uniform(.96, 1.05), d, g)
    y += air(t, 300, 2300) * puff(t, 0, .001, .011) * .17
    y += air(t, 900, 3200) * puff(t, .055, .012, .026) * .05       # sole rolling off the board
    y += ring(t, .088, 118 * r, .035, .26, .002, 30)
    if take % 2: y += ring(t, .12, 640 * r, .03, .05) * (1 + np.sin(2 * np.pi * 58 * t))
    save('stepWood', y)
for take in range(4):
    r = rng.uniform(.93, 1.08)
    t = secs(.27)
    y = ring(t, 0, 148 * r, .021, .75, .001, 90) + ring(t, 0, 63 * r, .035, .5, .002)
    y += air(t, 1500, 6400) * puff(t, 0, .0006, .007) * .26
    y += air(t, 700, 3000) * puff(t, .012, .006, .032) * .10
    y += air(t, 2200, 7000) * puff(t, .083, .004, .016) * .07
    save('stepStone', y)


def splash(t, start, amount, drops):
    y = air(t, 700, 5200) * puff(t, start, .006, .05) * .30 * amount
    y += air(t, 2600, 9000) * puff(t, start + .02, .02, .085) * .12 * amount
    for _ in range(drops):                                          # each bubble chirps upward
        at = start + .015 + rng.exponential(.055)
        x = (t - at).clip(0)
        hz = rng.uniform(520, 1750)
        y += np.sin(2 * np.pi * (hz * x + hz * rng.uniform(4, 9) * x * x)) * np.exp(-x / rng.uniform(.006, .016)) * (t >= at) * rng.uniform(.05, .16) * amount
    return y


for take in range(3):
    t = secs(.40)
    save('stepWet', ring(t, 0, 141, .022, .6, .001, 80) + air(t, 1500, 6000) * puff(t, 0, .0006, .007) * .16 + splash(t, .004, .72, 9))
for take in range(3):
    t = secs(.52)
    save('stepWater', ring(t, 0, 104, .045, .55, .004, 50) + splash(t, 0, 1.15, 20) + splash(t, .15, .4, 9))

# --- Steel. Struck bars have uneven modes. Close pairs beat against each other.
def steel(t, start, base, decay, count, tilt=.75):
    y = np.zeros_like(t)
    for n in range(count):
        hz = base * (n + 1.506) ** 2 / 1.506 ** 2 * rng.uniform(.985, 1.015) if n else base
        if hz > 10800: break
        d = decay / (1 + .42 * n)
        y += ring(t, start, hz, d, tilt ** n) + ring(t, start, hz * 1.0037, d * .9, .55 * tilt ** n)
    return y


for take in range(2):
    t = secs(1.5)
    y = steel(t, 0, 1174.7 * (1 + .035 * take), .46, 7) * .46
    y += steel(t, .004, 1761 * (1 - .02 * take), .34, 5) * .30 + steel(t, .011, 2637, .25, 3) * .16
    y += air(t, 2400, 9500) * puff(t, 0, .0004, .013) * .42 + ring(t, 0, 196, .035, .5, .0008, 160)
    y += sweep(t, [(0, 6400, 1500, 0), (.03, 6400, 1500, .5), (.4, 3300, 900, .05), (1.5, 2800, 600, 0)]) * .4
    save('parry', y)
for take in range(2):
    t = secs(.52)
    y = steel(t, 0, 742 * (1 + .06 * take), .10, 6, .8) * .42 + ring(t, 0, 172, .042, .8, .001, 110)
    y += air(t, 1300, 7200) * puff(t, 0, .0005, .012) * .42 + air(t, 2500, 6000) * puff(t, .035, .008, .05) * .08
    save('guard', y)
t = secs(.46)
save('glance', steel(t, 0, 1385, .13, 5) * .5 + air(t, 2800, 9000) * puff(t, 0, .001, .03) * .3)
t = secs(.75)
save('glint', sum(ring(t, .05 + i * .032, hz, .17, .7 ** i, .012) for i, hz in enumerate((2349.3, 3520, 4698.6, 7040)))
     + sweep(t, [(0, 3000, 900, 0), (.09, 7600, 1500, .5), (.4, 9000, 1200, 0), (.75, 9000, 1200, 0)]) * .55)
t = secs(.62)                                                       # two low throbs: get out of the way
save('warn', sum((ring(t, at, 98, .13, 1, .012) + ring(t, at, 103.8, .13, .9, .012) + ring(t, at, 196, .07, .5, .01)
                  + ring(t, at, 415, .05, .3, .008) + air(t, 300, 1400) * puff(t, at, .012, .05) * .13) for at in (0, .19)))
t = secs(.55)
save('ready', ring(t, 0, 1174.7, .10, .5) + ring(t, .012, 1760, .13, .5) + air(t, 2000, 7000) * puff(t, 0, .001, .01) * .12)

# --- Blows. Cloth, lacquer and shadow. No wet sounds.
for take in range(3):
    r = rng.uniform(.92, 1.08)
    t = secs(.42)
    y = ring(t, .004, 92 * r, .062, 1, .001, 190) + air(t, 700, 3400) * puff(t, 0, .0008, .026) * .40
    y += air(t, 240, 900) * puff(t, .01, .004, .055) * .22 + ring(t, .002, 1310 * r, .024, .16) + ring(t, .002, 2140 * r, .017, .1)
    save('hit', y)
t = secs(.8)
y = ring(t, .004, 58, .15, 1.2, .001, 260) + ring(t, .004, 121, .07, .6, .001, 120) + air(t, 420, 2600) * puff(t, 0, .0008, .045) * .46
save('heavy', y + steel(t, .002, 604, .16, 4) * .12 + air(t, 160, 620) * puff(t, .03, .02, .15) * .2)
t = secs(.72)
save('counterHit', ring(t, .003, 78, .10, 1, .001, 230) + air(t, 700, 4200) * puff(t, 0, .0007, .03) * .42 + steel(t, 0, 1174.7, .24, 5) * .26)
t = secs(.46)
save('hurt', ring(t, 0, 84, .085, 1, .002, 120) + air(t, 260, 1500) * puff(t, .004, .004, .06) * .34 + air(t, 500, 1100) * swell(t, .15, .05) * .1)
for take in range(3):
    t = secs(.36)
    m = rng.uniform(.085, .11)
    save('swing', sweep(t, [(0, 380, 220, 0), (m, 1500 + 250 * take, 620, 1), (m + .07, 900, 480, .45), (.34, 360, 200, 0)])
         + sweep(t, [(0, 4000, 900, 0), (m, 6200, 1300, .32), (m + .08, 5000, 900, 0), (.36, 5000, 900, 0)]))
t = secs(.56)
save('finishSwing', sweep(t, [(0, 190, 140, 0), (.17, 760, 380, 1), (.27, 420, 260, .6), (.55, 170, 120, 0)])
     + sweep(t, [(0, 2600, 700, 0), (.17, 4600, 1100, .3), (.3, 3000, 700, 0), (.56, 3000, 700, 0)]) + ring(t, .06, 74, .12, .10, .05))
t = secs(1.6)
y = ring(t, 0, 41, .34, 1.4, .002, 420) + ring(t, 0, 83, .16, .7, .002, 260) + air(t, 160, 1900) * puff(t, 0, .001, .09) * .5
y += air(t, 40, 160) * puff(t, .02, .05, .42) * .28
for _ in range(26):
    at = .09 + rng.exponential(.23)
    y += ring(t, at, rng.uniform(420, 2600), rng.uniform(.006, .022), rng.uniform(.04, .16))
save('slam', y)
t = secs(1.1)                                                        # an iron clasp giving way
y = steel(t, 0, 418, .30, 6, .82) * .42 + air(t, 900, 8000) * puff(t, 0, .0004, .02) * .6 + ring(t, 0, 66, .14, .9, .001, 200)
y += sum(steel(t, at, hz, .09, 3) * g for at, hz, g in ((.17, 1510, .15), (.29, 1240, .12), (.37, 1890, .08), (.52, 1366, .05)))
save('crack', y)
t = secs(.5)                                                         # a silk cord parting
y = air(t, 1700, 8200) * puff(t, 0, .002, .034) * .5 + ring(t, .012, 392, .09, .5, .001, 180) + ring(t, .012, 786, .05, .25, .001, 260)
save('snap', y + air(t, 900, 3000) * swell(t, .15, .055) * .09)

# --- Bow. A dry rope creak under load, then a string and moving air.
t = secs(.78)
y, at, k = np.zeros_like(t), .02, 0
while at < .70:
    pull = at / .7
    for hz, d, g in ((610, .011, 1), (1130, .008, .7), (1985, .005, .4), (238, .016, .5)):
        y += ring(t, at, hz * (1 + .34 * pull), d, g * (.35 + .65 * pull) * rng.uniform(.5, 1))
    at += 1 / (34 + 52 * pull) * rng.uniform(.65, 1.5)
save('drawCreak', y + air(t, 800, 2600) * swell(t, .5, .2) * .08)
t = secs(.55)
y = sum(ring(t, .001, 164.8 * n, .10 / (1 + .3 * n), .62 ** (n - 1), .0008, 26 * n) for n in range(1, 9))
y += air(t, 900, 5200) * puff(t, 0, .0006, .012) * .45
save('bow', y + sweep(t, [(0, 3400, 900, 0), (.03, 3600, 900, .5), (.3, 1500, 500, 0), (.55, 1500, 500, 0)]) * .7)

# --- Body movement.
t = secs(.36)
save('dodge', sweep(t, [(0, 420, 260, 0), (.08, 980, 480, 1), (.2, 560, 320, .4), (.35, 300, 200, 0)]) + ring(t, .19, 96, .03, .10))
t = secs(.34)
save('land', ring(t, 0, 71, .065, 1, .002, 100) + ring(t, .002, 164, .03, .5) + air(t, 300, 2400) * puff(t, 0, .001, .024) * .25)
t = secs(.44)
save('wood', ring(t, 0, 176, .05, 1, .001, 60) + ring(t, 0, 402, .042, .5) + ring(t, 0, 733, .024, .3) + air(t, 700, 3800) * puff(t, 0, .0006, .012) * .3)
t = secs(1.1)
save('collect', sum(ring(t, at, hz, d, g, .001) + ring(t, at, hz * 2.003, d * .5, g * .3) + ring(t, at, hz * 3.01, d * .25, g * .14)
                    for at, hz, d, g in ((0, 587.3, .24, .8), (.085, 880, .34, .8))))

# --- The great bell. A slow beat, a hum note an octave down and a soft wooden strike.
t = secs(6.2)
y = np.zeros_like(t)
for ratio, d, g in ((.5, 3.2, .52), (1, 2.6, 1), (1.505, 1.3, .34), (2.01, 1.7, .55), (2.74, .95, .36), (3.76, .6, .30), (5.02, .36, .2), (6.6, .2, .13)):
    y += ring(t, 0, 146.8 * ratio, d, g, .003) + ring(t, 0, 146.8 * ratio + .85 + .5 * ratio, d * .92, g * .62, .003)
save('bell', y + ring(t, 0, 92, .05, 1.1, .002, 80) + air(t, 200, 1500) * puff(t, 0, .002, .03) * .3)

# --- The siblings' signal. Two bright knocks on old wood, then one long scrape.
def knock(t, at, r=1.):
    y = ring(t, at, 187 * r, .062, 1, .0008, 70) + ring(t, at, 421 * r, .055, .72) + ring(t, at, 768 * r, .038, .5)
    return y + ring(t, at, 1290 * r, .02, .3) + air(t, 900, 5200) * puff(t, at, .0004, .007) * .42


def scrape(t, at, length=.72):
    """Steel along a rail: grains that slow and drop in pitch, over a thin metal voice."""
    y, x, k = np.zeros_like(t), 0., 0
    while x < length:
        u = x / length
        y += air_grain(t, at + x, 3500 - 1700 * u, (.35 + .65 * np.sin(np.pi * min(1, u * 1.15 + .12))) * (1 - .25 * u))
        x += rng.uniform(.004, .0075) * (1 + .8 * u)
    body = sum(np.sin(2 * np.pi * (hz * (t - at) - hz * .11 * (t - at) ** 2)) * g for hz, g in ((1462, .10), (2281, .07), (3176, .05)))
    return y * .62 + body * np.where((t > at) & (t < at + length), np.sin(np.pi * ((t - at) / length).clip(0, 1)) ** .7, 0)


def air_grain(t, at, hz, gain):
    out, i, n = np.zeros_like(t), round(at * rate), round(.011 * rate)
    if i + n > len(t): return out
    x = np.arange(n) / rate
    out[i:i + n] = np.sin(2 * np.pi * hz * rng.uniform(.8, 1.25) * x + rng.uniform(0, 6)) * np.hanning(n) * gain * rng.uniform(.3, 1)
    return out


t = secs(.42)
save('knock', knock(t, 0))
save('knock', knock(t, 0, .945))
t = secs(.92)
save('scrape', scrape(t, .01))
t = secs(2.0)
save('motif', knock(t, 0) + knock(t, .36, .945) + scrape(t, .88, .82) * .72)

# --- Whispers. Breath shaped by three moving mouth resonances. (time, F1, F2, F3, breath)
def whisper(length, mouth, clicks=()):
    size, hop = 384, 96
    t = secs(length)
    y, window, f = np.zeros(len(t) + size), np.hanning(size), np.fft.rfftfreq(size, 1 / rate)
    rows = np.array(mouth, float).T
    for i in range(0, len(t), hop):
        f1, f2, f3, g = (np.interp(i / rate, rows[0], row) for row in rows[1:])
        shape = .42 * np.exp(-.5 * ((f - f1) / 130) ** 2) + np.exp(-.5 * ((f - f2) / 190) ** 2) + .8 * np.exp(-.5 * ((f - f3) / 300) ** 2) + .013 * np.exp(-.5 * ((f - 5200) / 1500) ** 2)
        y[i:i + size] += np.fft.irfft(np.fft.rfft(rng.normal(size=size)) * shape) * window * g
    y = y[:len(t)]
    for at, low, high, d, g in clicks: y += air(t, low, high) * puff(t, at, .001, d) * g * y.std() * 6
    ghost = np.zeros_like(y)                                        # a few faint voices around the first
    for delay, g in ((.043, .5), (.097, .36), (.171, .24), (.262, .15)):
        n = round(delay * rate)
        ghost[n:] += y[:-n] * g
    y += ghost
    return y + y[::-1] * .13 * np.linspace(1, 0, len(y)) ** 2


save('voiceKavi', whisper(1.35, [(0, 500, 1500, 2500, 0), (.12, 700, 1650, 2500, .1), (.17, 820, 1300, 2500, 1), (.42, 780, 1250, 2450, .9),
     (.50, 380, 1100, 2300, .25), (.58, 330, 2250, 3000, .9), (.86, 300, 2350, 3100, .6), (1.05, 300, 2300, 3000, 0), (1.35, 300, 2300, 3000, 0)], [(.12, 1500, 4200, .018, .5)]))
save('voiceFumi', whisper(1.35, [(0, 400, 1000, 2300, 0), (.10, 900, 1900, 5200, .5), (.24, 380, 1150, 2300, .9), (.45, 360, 1050, 2250, .8),
     (.53, 270, 950, 2200, .18), (.62, 320, 2250, 3000, .9), (.90, 300, 2350, 3100, .55), (1.08, 300, 2300, 3000, 0), (1.35, 300, 2300, 3000, 0)], [(.09, 2500, 9000, .06, .18)]))
save('voiceEmi', whisper(1.3, [(0, 480, 1800, 2600, 0), (.13, 520, 1950, 2700, 1), (.40, 480, 2050, 2700, .85), (.49, 270, 1100, 2300, .16),
     (.58, 320, 2300, 3050, .95), (.88, 300, 2380, 3150, .55), (1.06, 300, 2300, 3000, 0), (1.3, 300, 2300, 3000, 0)]))
save('whisper', whisper(2.0, [(0, 400, 1300, 2500, 0), (.2, 620, 1500, 2600, .5), (.35, 330, 2100, 2900, .8), (.55, 300, 1000, 2300, .2), (.7, 760, 1250, 2500, 1),
     (.95, 420, 900, 2300, .4), (1.1, 340, 2200, 3000, .7), (1.35, 640, 1500, 2600, .5), (1.75, 400, 1300, 2500, 0), (2, 400, 1300, 2500, 0)], [(.3, 2600, 8000, .05, .12), (.98, 2600, 8000, .05, .10)]))

if __name__ == '__main__':
    clips = {k: [base64.b64encode(np.round(y * 32767).astype('<i2').tobytes()).decode('ascii') for y in takes] for k, takes in bank.items()}
    out = Path('assets/audio/shrine.js')
    out.write_text('// ASTRA original effects. Source in art/source/shrine-audio.py\nwindow.AstraShrineSounds=' +
                   json.dumps(dict(rate=rate, clips=clips), separators=(',', ':')) + ';\n', encoding='ascii')
    print(len(bank), 'sounds,', sum(map(len, bank.values())), 'takes,', round(sum(len(y) for v in bank.values() for y in v) / rate, 1), 's,', out.stat().st_size, 'bytes')
