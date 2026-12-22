"""Shrinks and packs the art into a few files the game loads. python pack.py <art dir> <src dir> <assets dir>
A pack is: 4-byte header length, JSON header {name: [offset, length]}, then the files.
python pack.py add <art dir> <assets dir> name...   puts a few newly built vehicles into the army pack that is already there."""
import sys, os, json, struct, io, glob
import numpy as np
from PIL import Image
ADD = sys.argv[1] == 'add'; ART, SRC, OUT = (sys.argv[2], None, sys.argv[3]) if ADD else sys.argv[1:4]
Image.MAX_IMAGE_PIXELS = None
def webp(im, q): b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6, alpha_quality=85, exact=True); return b.getvalue()
def img(p, s, q, mode='RGB'): return webp(Image.open(p).convert(mode).resize(s if isinstance(s, tuple) else (s, s), Image.LANCZOS), q)
def pack(name, files):
    h, body, at = {}, [], 0
    for k, b in files.items():
        b += b'\0' * (-len(b) % 4); h[k] = [at, len(b)]; body.append(b); at += len(b)
    j = json.dumps(h, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    d = struct.pack('<I', len(j)) + j + b''.join(body)
    os.makedirs(OUT, exist_ok=True); open(f'{OUT}/{name}.bin', 'wb').write(d); print(f'{name}: {len(d) // 1024} KB, {len(files)} files')
def model(F, d, n, c, s):
    F[n + '.json'] = open(f'{d}/{n}.json', 'rb').read(); F[n + '.geo'] = open(f'{d}/{n}.bin', 'rb').read()
    find = lambda k: (glob.glob(f'{d}/{n}_{k}.*') or [None])[0]
    F[n + '.c'] = img(find('color'), c, 82)
    if find('normal'): F[n + '.n'] = img(find('normal'), s, 84)
    if find('orm'): F[n + '.o'] = img(find('orm'), s, 76)
BIG = {'colossus': (1024, 512), 'command': (1024, 512), 'goliath': (1024, 512)}
SMALL = {'mine': (128, 64), 'wasp': (256, 128), 'falcon': (512, 256), 'barricade': (512, 256), 'rifle': (512, 256), 'rocket': (512, 256), 'conscript': (512, 256), 'breaker': (512, 256)}
def icon(n): Image.open(f'{ART}/out/{n}_icon.png').convert('RGBA').resize((240, 168), Image.LANCZOS).save(f'{OUT}/icons/{n}.webp', quality=84, method=6)
if ADD:
    b = open(f'{OUT}/army.bin', 'rb').read(); n = struct.unpack('<I', b[:4])[0]; F = {k: b[4 + n + o:4 + n + o + l] for k, (o, l) in json.loads(b[4:4 + n]).items()}
    for k in sys.argv[4:]: model(F, f'{ART}/out', k, *BIG.get(k, SMALL.get(k, (1024, 512)))); icon(k)
    pack('army', F); sys.exit()
army = [os.path.basename(f)[:-5] for f in sorted(glob.glob(f'{ART}/out/*.json'))]
F = {}
for n in army: model(F, f'{ART}/out', n, *BIG.get(n, SMALL.get(n, (1024, 512))))
pack('army', F)
F = {}
for n in ('rocka', 'rockb', 'rockc', 'barrel', 'crate', 'jersey', 'tyre', 'log'): model(F, f'{ART}/props', n, 256, 128)
for n in ('house', 'housb', 'block', 'works', 'shed'):
    if os.path.exists(f'{ART}/props/{n}_orm.png'): model(F, f'{ART}/props', n, 1024, 512)
for n in ('fir', 'firsnow', 'leaf', 'quiver', 'shrub', 'shrubb', 'dead'):
    a, s = Image.new('RGBA', (1024, 256)), Image.new('L', (512, 128))
    for v in range(4):
        a.paste(Image.open(f'{ART}/props/{n}_{v}.png').convert('RGBA'), (v * 256, 0)); s.paste(Image.open(f'{ART}/props/{n}_{v}s.png').convert('RGBA').getchannel('A'), (v * 128, 0))
    r = np.array(a).astype('f4'); m = r[..., 3] > 8          # bleed leaf colour outward so edges do not go dark
    if n in ('shrub', 'shrubb'): r[..., :3] = np.clip(r[..., :3] * 1.9 + 6, 0, 255)
    fill = np.array([r[..., i][m].mean() for i in range(3)]); r[~m, :3] = fill
    F[n + '.t'] = webp(Image.fromarray(r.astype('u1'), 'RGBA'), 80); F[n + '.s'] = webp(s.convert('RGB'), 70); F[n + '.json'] = open(f'{ART}/props/{n}.json', 'rb').read()
R, A = np.zeros((1024, 2048, 3), 'u1'), np.zeros((1024, 2048), 'u1')
for n, x, y, w, h in (('boom', 0, 0, 1020, 1020), ('dirt', 1024, 0, 768, 512), ('flame', 1024, 512, 768, 512), ('puff', 1792, 0, 512, 512)):
    z = np.load(f'{ART}/fx/{n}.npz'); r, a = z['rgb'], z['a']
    if n == 'puff':                              # 4x4 sheet laid out as 2x8
        f = [(r[j * 128:j * 128 + 128, i * 128:i * 128 + 128], a[j * 128:j * 128 + 128, i * 128:i * 128 + 128]) for j in range(4) for i in range(4)]
        for i, (p, q) in enumerate(f): X, Y = 1792 + (i % 2) * 128, (i // 2) * 128; R[Y:Y + 128, X:X + 128] = p; A[Y:Y + 128, X:X + 128] = q
    else: R[y:y + h, x:x + w] = r[:h, :w]; A[y:y + h, x:x + w] = a[:h, :w]
F['fx.c'] = webp(Image.fromarray(R), 84); F['fx.a'] = webp(Image.fromarray(np.dstack([A] * 3)), 84)
# tread links, drawn once and shared by every tracked vehicle
t = np.zeros((128, 128), 'f4'); yy, xx = np.mgrid[0:128, 0:128] / 128
pad = (np.abs(xx - .5) < .36) & (yy < .8); t[pad] = .7; t[(np.abs(xx - .5) < .06) & (yy < .8)] = 1; t[(np.abs(yy - .4) < .07) & (np.abs(xx - .5) < .42)] = .45; t[yy > .82] = .35
g = np.random.default_rng(1).normal(0, 1, (128, 128)); from scipy.ndimage import gaussian_filter as gf
t = gf(t, .8, mode='wrap'); nz = gf(g, 1.2, mode='wrap') * 2 + gf(g, 5, mode='wrap') * 6
c = np.stack([58 + 62 * t + nz * 7, 52 + 54 * t + nz * 6, 46 + 46 * t + nz * 5], -1)
F['track.c'] = webp(Image.fromarray(np.clip(c, 0, 255).astype('u1')), 82)
dx, dy = np.roll(t, -1, 1) - np.roll(t, 1, 1), np.roll(t, -1, 0) - np.roll(t, 1, 0); nn = np.dstack([-dx * 2.4, dy * 2.4, np.ones_like(t)]); nn /= np.linalg.norm(nn, axis=2, keepdims=True)
F['track.n'] = webp(Image.fromarray(((nn * .5 + .5) * 255).astype('u1')), 88)
def env(p, w=128):                               # sky light, as half floats
    b = open(p, 'rb').read(); i = b.index(b'\n\n') + 2; e = b.index(b'\n', i); dim = b[i:e].split(); H, W = int(dim[1]), int(dim[3]); p = e + 1; o = np.zeros((H, W, 4), 'u1')
    for y in range(H):
        p += 4
        for c in range(4):
            x = 0
            while x < W:
                k = b[p]; p += 1
                if k > 128: o[y, x:x + k - 128, c] = b[p]; p += 1; x += k - 128
                else: o[y, x:x + k, c] = np.frombuffer(b[p:p + k], 'u1'); p += k; x += k
    f = o[..., :3] * np.exp2(o[..., 3:].astype('f4') - 136); f = np.minimum(f, 14)   # the sun itself is a separate light
    f = f.reshape(w // 2, H // (w // 2), w, W // w, 3).mean((1, 3)); return np.dstack([f, np.ones(f.shape[:2])]).astype('f2').tobytes()
for k, f in (('day', 'kloofendal_48d_partly_cloudy_puresky'), ('grey', 'overcast_soil_puresky'), ('night', 'moonless_golf'), ('dusk', 'qwantani_dusk_2_puresky')): F[f'env.{k}'] = env(f'{SRC}/hdri/{f}.hdr')
pack('field', F)
G = dict(fields='forrest_ground_01 brown_mud_leaves_01 dirt_aerial_03 rock_face_03', desert='sand_01 dry_ground_rocks dirt_aerial_03 cliff_side', snow='snow_02 snow_field_aerial brown_mud rock_face_03', river='sparse_grass coast_sand_rocks_02 rocky_trail rock_face_03',
         highland='aerial_grass_rock aerial_rocks_02 rocky_trail rock_face_03', night='concrete_debris cracked_concrete asphalt_02 brown_mud', ash='burned_ground_01 brown_mud worn_asphalt rock_face', dusk='dry_ground_rocks burned_ground_01 dirt_aerial_03 cliff_side')
for k, v in G.items():
    F = {}
    for i, n in enumerate(v.split()):
        F[f'{i}.c'] = img(f'{SRC}/tex/{n}_diff.jpg', 512, 82)
        nn = np.array(Image.open(f'{SRC}/tex/{n}_nor.jpg').convert('RGB').resize((512, 512), Image.LANCZOS)); d = np.array(Image.open(f'{SRC}/tex/{n}_disp.jpg').convert('L').resize((512, 512), Image.LANCZOS)).astype('f4')
        lo, hi = np.percentile(d, [2, 98]); nn[..., 2] = np.clip((d - lo) / max(1, hi - lo) * 255, 0, 255)      # blue holds height
        F[f'{i}.n'] = webp(Image.fromarray(nn), 86)
    pack('ground-' + k, F)
os.makedirs(f'{OUT}/icons', exist_ok=True)
for n in army: icon(n)
print('icons', sum(os.path.getsize(f) for f in glob.glob(f'{OUT}/icons/*')) // 1024, 'KB')
