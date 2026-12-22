"""Builds every battlefield sound from CC0 recordings plus synthesis, then packs them into one file.
python mix.py <raw sounds> <voice wavs> <out dir>"""
import sys, os, json, subprocess, io, numpy as np, soundfile as sf
from scipy import signal
RAW, VO, OUT = sys.argv[1:4]
SR = 44100
rng = np.random.default_rng(4)
def load(f, a=0, d=None, rate=1.0):
    p = subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(a), *(['-t', str(d)] if d else []), '-i', f'{RAW}/{f}', '-ac', '1', '-ar', str(int(SR / rate)), '-f', 'f32le', '-'], capture_output=True).stdout
    return np.frombuffer(p, 'f4').copy()
def trim(x, th=.03):                             # start right on the attack
    i = np.argmax(np.abs(x) > th * np.abs(x).max()); return x[max(0, i - 60):]
def filt(x, lo=None, hi=None, o=2):
    if lo: x = signal.sosfilt(signal.butter(o, lo, 'high', fs=SR, output='sos'), x)
    if hi: x = signal.sosfilt(signal.butter(o, hi, 'low', fs=SR, output='sos'), x)
    return x
def fade(x, d, o=.3):
    n = int(d * SR); x = np.pad(x, (0, max(0, n - len(x))))[:n].copy(); m = int(o * n); x[-m:] *= np.linspace(1, 0, m) ** 1.6; return x
def mix(*xs):
    n = max(len(x) for x, _ in xs); y = np.zeros(n)
    for x, g in xs: y[:len(x)] += x / (np.abs(x).max() + 1e-9) * g
    return y
def thump(f0=90, f1=32, d=.5, k=9):
    t = np.arange(int(d * SR)) / SR; f = f1 + (f0 - f1) * np.exp(-t * 14); return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * k)
def crackle(d, k=4, lo=200, hi=5000):
    t = np.arange(int(d * SR)) / SR; return filt(rng.normal(0, 1, len(t)), lo, hi) * np.exp(-t * k)
def norm(x, g=.9, drive=1.0):
    x = x / (np.abs(x).max() + 1e-9); return np.tanh(x * drive * 1.2) / np.tanh(drive * 1.2) * g
def loop(x, f=.25):                              # cross-fade ends
    m = int(f * SR); y = x[:-m].copy(); r = np.linspace(0, 1, m); y[:m] = y[:m] * np.sqrt(r) + x[-m:] * np.sqrt(1 - r); return y
G = 'gunshot-sounds/x/sounds/'
G = G if os.path.exists(f'{RAW}/{G}sks.wav') else 'gunshot-sounds/x/'
B = '25-cc0-bang-firework-sfx/x/'
S = {}
S['rifle'] = norm(fade(mix((filt(trim(load(G + 'sks.wav')), 160), .8), (filt(trim(load(B + 'shot_02.ogg')), 300), .35)), .28, .7), .75, 1.4)
S['mg'] = norm(fade(mix((filt(trim(load(G + 'sks.wav', rate=.86)), 90), .9), (thump(120, 55, .12, 26), .5), (trim(load(B + 'shot_01.ogg')), .3)), .3, .7), .85, 1.8)
S['auto'] = norm(fade(mix((trim(load(G + 'mosin.wav', rate=.78)), .8), (thump(110, 45, .2, 18), .8), (trim(load(B + 'cannon_05.ogg')), .5)), .38, .6), .88, 1.8)
S['tank'] = norm(fade(mix((trim(load('cannon-fire/cannon_fire_0.ogg')), .7), (trim(load(B + 'bang_03.ogg', rate=.8)), .8), (thump(95, 30, .7, 6), 1), (crackle(1.2, 5, 120, 3000), .3)), 1.5, .7), .95, 2)
S['at'] = norm(fade(mix((trim(load(B + 'bang_07.ogg', rate=.92)), .9), (trim(load(G + 'mosin.wav', rate=.6)), .6), (thump(130, 40, .4, 9), .8)), 1.1, .7), .92, 2)
S['howitzer'] = norm(fade(mix((trim(load(B + 'cannon_02.ogg', rate=.72)), .9), (trim(load('cannon-fire/cannon_fire_0.ogg', rate=.8)), .7), (thump(80, 26, 1.0, 4), 1)), 2.1, .7), .95, 2)
S['siege'] = norm(fade(mix((trim(load('cannon-hit/cannon_hit_0.ogg', rate=.75)), .8), (trim(load(B + 'bang_01.ogg', rate=.6)), .9), (thump(75, 22, 1.4, 3), 1)), 2.8, .7), .98, 2.4)
S['rocket'] = norm(fade(mix((trim(load('rocket-launch/x/launch.wav', d=2.2) if os.path.exists(f'{RAW}/rocket-launch/x/launch.wav') else crackle(2, 2)), .8), (crackle(1.4, 3.2, 300, 6000), .5)), 1.5, .8), .7, 1.3)
t = np.arange(int(1.3 * SR)) / SR
S['rail'] = norm(fade(mix((np.sin(2 * np.pi * np.cumsum(2600 * np.exp(-t * 9) + 60) / SR) * np.exp(-t * 6), .5), (crackle(1.3, 7, 900, 11000), .7), (trim(load(B + 'bang_09.ogg', rate=.8)), .9), (thump(140, 28, .8, 5), 1)), 1.3, .6), .95, 2)
S['boom1'] = norm(fade(mix((trim(load('explosion-0/explosion.wav')), .8), (trim(load(B + 'bang_10.ogg', rate=.85)), .7), (thump(85, 30, .6, 7), .8)), 1.2, .7), .85, 1.8)
S['boom2'] = norm(fade(mix((trim(load('chunky-explosion/Chunky_Explosion.mp3')), .9), (thump(75, 25, 1.0, 4.5), .9), (crackle(2.2, 2.6, 80, 2500), .35)), 2.6, .7), .95, 2)
S['boom3'] = norm(fade(mix((trim(load('battle-at-sea/ship_destroyed_short.ogg', d=5)), .9), (trim(load('chunky-explosion/Chunky_Explosion.mp3', rate=.7)), .8), (thump(65, 20, 1.8, 2.4), 1)), 4.4, .6), 1, 2.4)
S['far'] = norm(fade(filt(load('explosion-somewhere-far/explosion_somewhere_far.mp3'), None, 900), 2.8, .6), .6)
S['dirt'] = norm(fade(mix((trim(load(B + 'cannon_04.ogg', rate=.7)), .8), (crackle(1.2, 5, 150, 4000), .6), (thump(80, 30, .5, 8), .8)), 1.3, .7), .85, 1.8)
S['clang'] = norm(fade(mix((trim(load('impact/x/qubodupImpactMetal.ogg') if os.path.exists(f'{RAW}/impact/x/qubodupImpactMetal.ogg') else crackle(.4, 9)), .9), (crackle(.25, 18, 1500, 9000), .3)), .55, .7), .6)
hf = 'helicopter-sfx/heli_0.ogg'
S['heli'] = norm(loop(load(hf, 8, 3.4)), .7)
n = int(3.2 * SR); t = np.arange(n) / SR
pulse = np.zeros(n); i = 0
while i < n: pulse[i:i + 2200] += (np.exp(-np.arange(2200) / 420) * rng.uniform(.7, 1.1))[:max(0, n - i)][:2200]; i += int(SR / 31 * rng.uniform(.97, 1.03))
S['engine'] = norm(loop(filt(pulse + rng.normal(0, .16, n), 38, 700, 2) + filt(rng.normal(0, .5, n), 900, 2600) * (.3 + .2 * np.sin(2 * np.pi * 9 * t))), .7)
S['drone'] = norm(loop(sum(signal.sawtooth(2 * np.pi * np.cumsum(f * (1 + .02 * np.sin(2 * np.pi * r * t + p))) / SR) for f, r, p in ((187, 5, 0), (241, 7, 1), (203, 4, 2), (372, 6, 3))) * 1.0), .4)
S['drone'] = filt(S['drone'], 150, 3800)
d = 4.2; t = np.arange(int(d * SR)) / SR; e = np.exp(-((t - 2.1) / .62) ** 2) + .25 * np.exp(-np.clip(t - 2.1, 0, None) * 1.1) * (t > 2.1)
S['jet'] = norm(filt(rng.normal(0, 1, len(t)), 60, 5200) * e + .5 * signal.sawtooth(2 * np.pi * np.cumsum(np.where(t < 2.1, 420, 420 - 190 * np.clip((t - 2.1) * 2, 0, 1))) / SR) * e * .4, .85, 1.4)
w = filt(rng.normal(0, 1, int(8 * SR)), 90, 520); w *= .55 + .45 * np.sin(2 * np.pi * np.arange(len(w)) / SR / 4 + 1) ** 2
S['wind'] = norm(loop(w, 1.0), .5)
f = filt(rng.normal(0, 1, int(4 * SR)), 200, 2400); f *= .4 + .6 * np.abs(filt(rng.normal(0, 1, len(f)), None, 14)) / .02 * .02
S['fire'] = norm(loop(f, .5), .5)
def tone(fs, d, k=8, w='sin'): t = np.arange(int(d * SR)) / SR; return sum(np.sin(2 * np.pi * q * t) for q in fs) * np.exp(-t * k) * np.minimum(1, t * 400)
S['click'] = norm(fade(mix((tone((1150, 1720), .07, 60), .5), (crackle(.04, 90, 1500, 9000), .6)), .07, .5), .4)
S['place'] = norm(fade(mix((S['clang'], .5), (thump(150, 60, .2, 18), 1)), .4, .6), .6)
S['deny'] = norm(np.concatenate([tone((220, 233), .11, 9), np.zeros(1200), tone((185, 196), .17, 9)]), .4)
S['cash'] = norm(np.concatenate([tone((988,), .07, 16), tone((1319, 2638), .24, 12)]), .3)
S['rank'] = norm(np.concatenate([tone((587, 880), .12, 9), tone((740, 1109), .12, 9), tone((880, 1319), .4, 5)]), .4)
t = np.arange(int(2.6 * SR)) / SR; hz = 205 + 150 * np.clip(t / .9, 0, 1) - 120 * np.clip((t - 1.5) / 1.1, 0, 1)
S['horn'] = norm(filt(signal.sawtooth(2 * np.pi * np.cumsum(hz) / SR) + signal.sawtooth(2 * np.pi * np.cumsum(hz * 1.007) / SR), 140, 1900) * np.minimum(1, t * 6) * np.minimum(1, (2.6 - t) * 2.2), .55)
for v in sorted(os.listdir(VO)):
    x, sr = sf.read(f'{VO}/{v}'); S[v[:-4]] = norm(signal.resample_poly(x, SR, sr), .85)
def enc(x, br, ch=1):
    b = io.BytesIO(); sf.write(b, np.clip(x, -1, 1).astype('f4'), SR, format='WAV', subtype='PCM_16')
    return subprocess.run(['ffmpeg', '-v', 'error', '-f', 'wav', '-i', '-', '-ac', str(ch), '-ar', '44100' if ch == 2 or br > 64 else '32000', '-b:a', f'{br}k', '-write_xing', '0', '-f', 'mp3', '-'], input=b.getvalue(), capture_output=True).stdout
os.makedirs(OUT, exist_ok=True); blob, idx = b'', {}
for k, x in S.items():
    e = enc(x, 48 if k[1] == '_' else 80); idx[k] = [len(blob), len(e)]; blob += e
open(f'{OUT}/audio.bin', 'wb').write(blob); json.dump(idx, open(f'{OUT}/audio.json', 'w'), separators=(',', ':'))
for n, src, a, d in (('menu', 'war-theme/war_theme_0.ogg', 0, 96), ('battle', 'some-militaristic-tune/march2_0.ogg', 0, 110)):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(a), '-t', str(d), '-i', f'{RAW}/{src}', '-af', f'loudnorm=I=-20,afade=t=in:d=1.5,afade=t=out:st={d - 4}:d=4', '-b:a', '80k', '-ar', '44100', f'{OUT}/{n}.mp3'])
print(len(S), 'sounds', len(blob) // 1024, 'KB')
