"""Radio voice lines, spoken by Kokoro (Apache-2.0) and put through a field-radio filter."""
import sys, os, numpy as np, soundfile as sf
from scipy import signal
from kokoro_onnx import Kokoro
M, OUT = sys.argv[1], sys.argv[2]
vs = {f[:-4]: np.fromfile(f'{M}/{f}', 'f4').reshape(-1, 1, 256) for f in os.listdir(M) if f.endswith('.bin') and f != 'voices.bin'}
np.savez(f'{M}/voices.npz', **vs)
k = Kokoro(f'{M}/m.onnx', f'{M}/voices.npz')
C, S, G = 'bf_emma', 'am_michael', 'bm_george'
L = {
 'v_start': (C, 'Commander on deck. Set your defenses.'), 'v_wave': (C, 'Enemy wave inbound.'), 'v_wave2': (C, 'Contact. Enemy approaching.'), 'v_armor': (C, 'Enemy armor approaching.'),
 'v_air': (C, 'Gunships inbound.'), 'v_drone': (C, 'Drones inbound.'), 'v_last': (C, 'Final wave. Hold the line.'), 'v_goliath': (C, 'Warning. Siege tank on the field.'), 'v_colossus': (C, 'Warning. The Colossus is here. All guns on it.'),
 'v_hq': (C, 'Command post under attack.'), 'v_lost': (C, 'Emplacement lost.'), 'v_unitlost': (C, 'Unit lost.'), 'v_depot': (C, 'Supply depot lost.'), 'v_ready': (C, 'Unit ready.'), 'v_built': (C, 'Construction complete.'),
 'v_funds': (C, 'Insufficient supplies.'), 'v_upgrade': (C, 'Upgrade complete.'), 'v_win': (C, 'The line held. Well done, Commander.'), 'v_lose': (C, 'The line has fallen.'),
 'v_barrage': (G, 'Artillery on the way.'), 'v_airstrike': (G, 'Airstrike inbound. Heads down.'), 'v_repair': (G, 'Repair crews moving.'), 'v_reserve': (G, 'Reserves are rolling.'), 'v_fire': (G, 'Firestorm on target.'),
 'a_tank1': (S, 'Rolling out.'), 'a_tank2': (S, 'Driver, advance.'), 'a_tank3': (S, 'Gunner, on target.'), 'a_inf1': (S, 'Moving up.'), 'a_inf2': (S, 'Copy that.'), 'a_inf3': (S, 'Weapons free.'), 'a_yes': (S, 'Yes, Commander.'), 'a_vet': (C, 'Unit promoted.'),
}
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(1)
for n, (v, t) in L.items():
    x, sr = k.create(t, voice=v, speed=1.12, lang='en-gb' if v[0] == 'b' else 'en-us')
    x = np.trim_zeros(np.where(np.abs(x) < .004, 0, x))
    b, a = signal.butter(3, [330, 3300], 'band', fs=sr)
    y = signal.lfilter(b, a, x)
    y = np.tanh(y / (np.abs(y).max() + 1e-6) * 2.6) * .62
    pad = int(sr * .07)
    y = np.concatenate([np.zeros(pad), y, np.zeros(pad)])
    hiss = signal.lfilter(*signal.butter(2, [900, 4200], 'band', fs=sr), rng.normal(0, 1, len(y))) * .022
    env = np.ones(len(y)); env[:200] = np.linspace(0, 1, 200); env[-400:] = np.linspace(1, 0, 400)
    y = (y + hiss) * env
    y[:int(sr * .012)] += rng.normal(0, .12, int(sr * .012)); y[-int(sr * .02):] += rng.normal(0, .08, int(sr * .02))     # squelch
    sf.write(f'{OUT}/{n}.wav', y.astype('f4'), sr)
    print(n, round(len(y) / sr, 2), end=' | ')
