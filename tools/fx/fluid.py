"""A small 3D fire and smoke solver. Renders explosions, dirt bursts, smoke and flames to flipbook sheets.

python fluid.py <boom|dirt|puff|flame> <out.png> [grid size]
Semi-Lagrangian advection, FFT pressure solve, vorticity confinement, then a lit volume render seen from the game camera.
"""
import sys, time
import numpy as np
from scipy import ndimage as nd
from PIL import Image

mode, out = sys.argv[1], sys.argv[2]
N = int(sys.argv[3]) if len(sys.argv) > 3 else 80
F = 'f4'
rng = np.random.default_rng({'boom': 5, 'dirt': 8, 'puff': 2, 'flame': 4}[mode])
cols, rows, px = {'boom': (6, 6, 170), 'dirt': (6, 4, 128), 'puff': (4, 4, 128), 'flame': (6, 4, 128)}[mode]
frames = cols * rows
sub = 2
X, Y, Z = np.meshgrid(*[np.arange(N, dtype=F)] * 3, indexing='ij')   # Z is up
c = N / 2
grid = np.stack([X, Y, Z])
k = 2 * np.pi * np.fft.fftfreq(N)
KX, KY, KZ = np.meshgrid(k, k, 2 * np.pi * np.fft.rfftfreq(N), indexing='ij')
K2 = KX ** 2 + KY ** 2 + KZ ** 2
K2[0, 0, 0] = 1
u = np.zeros((3, N, N, N), F)
D = np.zeros((N, N, N), F)     # smoke
T = np.zeros((N, N, N), F)     # heat


def blur_noise(s, seed):
    r = np.random.default_rng(seed)
    a = nd.gaussian_filter(r.normal(size=(N, N, N)).astype(F), s, mode='wrap')
    return a / a.std()


def adv(f, q):
    return nd.map_coordinates(f, q, order=1, mode='constant', cval=0, output=F)


def project(u, div_src=None):
    U = [np.fft.rfftn(u[i]) for i in range(3)]
    div = 1j * (KX * U[0] + KY * U[1] + KZ * U[2])
    if div_src is not None:
        div = div - np.fft.rfftn(div_src)
    p = -div / K2
    for i, q in enumerate((KX, KY, KZ)):
        U[i] = U[i] - 1j * q * p
    return np.stack([np.fft.irfftn(a, s=(N, N, N), axes=(0, 1, 2)).astype(F) for a in U])


def confine(u, eps):
    g = lambda a, ax: np.gradient(a, axis=ax)
    w = np.stack([g(u[2], 1) - g(u[1], 2), g(u[0], 2) - g(u[2], 0), g(u[1], 0) - g(u[0], 1)])
    m = np.sqrt((w ** 2).sum(0)) + 1e-5
    n = np.stack(np.gradient(m)).astype(F)
    n /= np.sqrt((n ** 2).sum(0)) + 1e-5
    return u + eps * np.cross(n, w, axis=0).astype(F)


def render(D, T, i):
    """Orthographic view tilted like the game camera, lit from the upper left."""
    a = np.deg2rad(38 if mode != 'flame' else 24)
    # view axes: s right (x), t up on screen, r away from the camera
    S = np.arange(px, dtype=F) / px * N
    R = np.arange(0, N, 1.0, dtype=F)
    ca, sa = np.cos(a), np.sin(a)
    t = (N * .5 - S)[None, :, None]                   # screen y, top first
    s = S[None, None, :]
    r = (R - N / 2)[:, None, None]
    x = np.broadcast_to(s, (len(R), px, px))
    z = np.broadcast_to(t * ca - r * sa * 1.0 + N * .46, (len(R), px, px))
    y = np.broadcast_to(c + t * sa + r * ca, (len(R), px, px))
    q = np.stack([x, y, z])
    k = np.clip(.95 + (.42 if mode != 'dirt' else .75) * adv(Q, q), .12, 1.9)
    d, h = adv(D, q) * k, adv(T, q) * (k if mode == 'boom' else 1)
    # light: march the density toward the sun in volume space, cheaply, by shifting
    L = np.zeros_like(D)
    acc = np.zeros_like(D)
    step = (-1.1, .7, 1.5)
    for j in range(1, 9):
        acc += nd.shift(D, [-g * j * 1.4 for g in step], order=0, mode='constant')
    L = adv(np.exp(-acc * .5), q)
    dens = {'boom': 1.05, 'dirt': .95, 'puff': .5, 'flame': .18}[mode]
    al = 1 - np.exp(-np.maximum(d, 0) * dens)
    tr = np.cumprod(np.concatenate([np.ones((1, px, px), F), 1 - al[:-1]]), 0)
    amb = {'boom': (.035, .031, .028), 'dirt': (.10, .078, .054), 'puff': (.42, .42, .43), 'flame': (.05, .045, .04)}[mode]
    sun = {'boom': (.17, .145, .12), 'dirt': (.36, .27, .175), 'puff': (.62, .6, .57), 'flame': (.12, .1, .08)}[mode]
    heat = np.clip(h, 0, 1.6)
    fire = np.stack([np.clip(heat * 2.3 - .3, 0, None) ** 1.5 * 2.3, np.clip(heat * 1.75 - .62, 0, None) ** 1.6 * 1.35, np.clip(heat * 1.5 - 1.15, 0, None) ** 1.7 * 1.1])
    img = np.zeros((px, px, 4), F)
    em = 0 if mode in ('dirt', 'puff') else {'boom': .2, 'flame': .3}[mode]
    for ch in range(3):
        col = amb[ch] + sun[ch] * L
        img[..., ch] = (tr * (al * col + fire[ch] * em)).sum(0)
    img[..., 3] = 1 - np.prod(1 - al, 0)
    glow = np.clip(img[..., :3].max(-1), 0, 1)
    img[..., 3] = np.maximum(img[..., 3], glow * .0)
    return img


def fade_edges(img):
    e = np.minimum.reduce([np.arange(px), np.arange(px)[::-1]]) / (px * .07)
    e = np.clip(e, 0, 1)
    return img * (e[:, None] * e[None, :])[..., None]


t0 = time.time()
n1, n2, n3 = blur_noise(2.2, 1), blur_noise(4.5, 2), blur_noise(1.2, 3)
g0 = N * .16
curl = np.stack([np.gradient(np.roll(n2, 7, 0), axis=1) - np.gradient(np.roll(n2, 15, 1), axis=2), np.gradient(n2, axis=2) - np.gradient(np.roll(n2, 7, 0), axis=0), np.gradient(np.roll(n2, 15, 1), axis=0) - np.gradient(n2, axis=1)]).astype(F) * (N * .06)
curl2 = np.stack([np.gradient(np.roll(n1, 7, 0), axis=1) - np.gradient(np.roll(n1, 15, 1), axis=2), np.gradient(n1, axis=2) - np.gradient(np.roll(n1, 7, 0), axis=0), np.gradient(np.roll(n1, 15, 1), axis=0) - np.gradient(n1, axis=1)]).astype(F) * (N * .03)
Q = (n1 * .6 + n3 * .6 + n2 * .3).astype(F)       # carried along with the gas: gives the fireball its dark crust
dist = np.sqrt((X - c) ** 2 + (Y - c) ** 2 + (Z - g0) ** 2)
core = np.exp(-(dist / (N * .09)) ** 2)
n1, n2 = [a - (a * core).sum() / core.sum() for a in (n1, n2)]      # keep the fuel load the same whatever the seed
sheet = np.zeros((rows * px, cols * px, 4), F)
total = frames * sub
warm = {'flame': 36, 'puff': 0}.get(mode, 0)
picked = []
for n in range(-warm, total + (10 * sub if mode == 'flame' else 0)):
    fr = n / sub
    src = None
    if mode == 'boom':
        if n < 3:
            m = np.clip(1.5 - dist / (N * .075) + n1 * .25 + n2 * .3, 0, 1)
            T = np.maximum(T, m * 1.65)
            D = np.maximum(D, m * 1.3)
            rad = np.stack([X - c, Y - c, (Z - g0) * 1.15 + N * .05]) / (dist + 2)
            u += rad * m * (N * .033) * (1 + .4 * n2)
        if n < 13:
            src = np.clip(D, 0, 1) * (.8 if n < 4 else .26) * (1 - n / 14) * (1 + .7 * n1 + .5 * n2)
        if n < 9:
            u += (curl * .5 + curl2 * .9) * np.clip(D, 0, 1)
        lift, cool, diss, eps = .15, .925 if n > 7 else .985, .976, .5
    elif mode == 'dirt':
        if n < 9:
            m = np.clip(1.15 - np.sqrt((X - c) ** 2 + (Y - c) ** 2) / (N * .085) + n1 * .3, 0, 1) * (np.abs(Z - g0) < N * .07)
            if n < 5:
                D = np.maximum(D, m * 1.7)
            u += np.stack([(X - c) * .03, (Y - c) * .03, np.full_like(X, N * .085)]) * m * (1 + .55 * n2 + .3 * n1)
            src = m * .62 * (1 - n / 10) * (1 + .9 * n1)
            u += (curl * .4 + curl2 * 1.3) * np.clip(D, 0, 1)
        lift, cool, diss, eps = -.02 if n > 10 else 0, .9, .955 if n > 16 else .99, .4
    elif mode == 'puff':
        if n < 3:
            m = np.clip(1.2 - np.sqrt((X - c) ** 2 + (Y - c) ** 2 + (Z - N * .42) ** 2) / (N * .16) + n1 * .28 + n2 * .3, 0, 1)
            D = np.maximum(D, m * 1.2)
            u += np.stack([n2, np.roll(n2, 9, 0), np.roll(n2, 17, 1)]) * .55 * m
            src = m * .16
        lift, cool, diss, eps = 0, .9, .985, .3
    else:
        m = np.clip(1.1 - np.sqrt((X - c) ** 2 + (Y - c) ** 2) / (N * .13) + np.roll(n1, n * 3, 2) * .4, 0, 1) * (np.abs(Z - N * .14) < N * .035)
        T = np.maximum(T, m * 1.25)
        D = np.maximum(D, m * .35)
        lift, cool, diss, eps = .15, .905, .955, .3
        src = m * .06
    u[2] += T * lift * (N / 80) - (0.0 if mode != 'dirt' else -D * lift)
    u = confine(u, eps)
    u = project(u, src)
    if mode != 'puff':
        u[2] = np.where(Z < g0 * .55, np.maximum(u[2], 0), u[2])
    spd = np.abs(u).max()
    if spd > N * .09:
        u *= N * .09 / spd
    q = grid - u
    D, T = adv(D, q) * diss, adv(T, q) * cool - .0035
    T = np.maximum(T, 0)
    Q = nd.map_coordinates(Q, q, order=1, mode='wrap', output=F)
    u = np.stack([adv(u[i], q) for i in range(3)]) * (.992 if mode != 'boom' else .965)
    if n >= 0 and n % sub == sub - 1:
        picked.append(render(D, T, n // sub))
if mode == 'flame':                                   # cross-fade the tail into the head so it loops
    for i in range(10):
        w = i / 10
        picked[i] = picked[i] * w + picked[frames + i] * (1 - w)
for i in range(frames):
    im = fade_edges(picked[i])
    if mode in ('boom', 'dirt', 'puff'):
        im *= min(1, (frames - 1 - i) / (frames * .3))
    r, q = divmod(i, cols)
    sheet[r * px:(r + 1) * px, q * px:(q + 1) * px] = im
# premultiplied colour, filmic squeeze on the hot core, gamma to sRGB
rgb = 1 - np.exp(-sheet[..., :3] * 1.35)
rgb = np.clip(rgb, 0, 1) ** (1 / 2.2)
a8 = np.clip(sheet[..., 3], 0, 1)
np.savez_compressed(out.replace('.png', '.npz'), rgb=(rgb * 255).astype('u1'), a=(a8 * 255).astype('u1'))
Image.fromarray(np.dstack([rgb * 255, np.maximum(a8, 0) * 255]).astype('u1'), 'RGBA').save(out)
bg = np.array([.36, .33, .25])
Image.fromarray((np.clip((rgb ** 2.2) + (1 - a8[..., None]) * bg ** 2.2, 0, 1) ** (1 / 2.2) * 255).astype('u1')).save(out.replace('.png', '_preview.jpg'))
print(mode, N, round(time.time() - t0, 1), 's')
