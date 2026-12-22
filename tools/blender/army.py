"""Every vehicle, emplacement and building in the game. Run through build.py."""
from kit import *
import random


def stowage(m, x, w, z, seed=1):
    """Rear turret basket: rail frame with rolled tarps, packs and cans."""
    r = random.Random(seed)
    for zz in (0, .28, .52):
        m.box((.05, w, .04), (x - .62, 0, z + zz), bev=0, mat='metal')
        for s in (1, -1):
            m.box((.66, .04, .04), (x - .3, s * w / 2, z + zz), bev=0, mat='metal')
    for i in range(5):
        m.box((.04, .04, .55), (x - .62, -w / 2 + w * i / 4, z + .26), bev=0, mat='metal')
    m.box((.62, w, .03), (x - .3, 0, z - .01), bev=0, mat='metal')
    m.roll((x - .32, -w * .2, z + .2), w * .5, .17)
    m.box((.4, w * .28, .34), (x - .3, w * .3, z + .19), (0, 0, 6), .05, 'cloth')
    m.box((.34, w * .2, .24), (x - .34, w * .02, z + .46), (0, 0, -9), .05, 'net')
    m.jerry((x - .14, -w * .42, z + .24), 90)


def hull(m, L, W, H, gc=.45, glacis=.95, rear=.25, deck=None):
    """Main tank hull: sloped nose, engine deck, fenders."""
    h = L / 2
    bw = W - 1.25
    m.side_profile([(-h + rear, gc), (h - glacis * .9, gc), (h, gc + H * .42), (h - glacis * 1.55, H + gc), (-h, H + gc), (-h - .02, gc + H * .55)], bw, bev=.03)
    for s in (1, -1):                       # sponsons over the tracks
        m.side_profile([(-h - .02, gc + H * .62), (h - .28, gc + H * .62), (h - glacis * 1.35, H + gc - .04), (-h - .02, H + gc - .04)], .68, (0, s * (W / 2 - .34), 0), .03)
        m.box((.55, .62, .035), (h - .06, s * (W / 2 - .33), gc + H * .575), (0, 12, 0), .01)
        m.box((.05, .6, .42), (-h - .1, s * (W / 2 - .33), gc + H * .42), (0, 10, 0), .01, 'rubber')
    return h, H + gc


def skirts(m, L, W, top, n=6, h=.62, era=False, thick=.05):
    for s in (1, -1):
        for i in range(n):
            w = L / n
            x = -L / 2 + w * (i + .5)
            m.box((w - .03, thick, h), (x, s * (W / 2 + thick / 2), top - h / 2), (s * -2, 0, 0), .012)
            if era:
                for k in range(2):
                    m.box((w * .44, .14, h * .52), (x + (k - .5) * w * .48, s * (W / 2 + .13), top - h * .36), (0, 0, 0), .02)


def deck_details(m, h, W, z, eng=2.1):
    m.grille((.95, W * .3, .05), (-h + .75, W * .2, z + .01), 8)
    m.grille((.95, W * .3, .05), (-h + .75, -W * .2, z + .01), 8)
    m.box((1.0, W * .62, .05), (-h + 1.85, 0, z + .01), bev=.015)
    for s in (1, -1):
        m.lamp((h - .75, s * W * .32, z - .38), .11)
        m.box((.9, .3, .2), (.2 - h * .1, s * (W / 2 - .3), z + .06), (0, 0, 0), .02)
        m.cable([(-h + .3, s * W * .37, z + .05), (-h + 1.6, s * W * .4, z + .05), (h * .2, s * W * .38, z + .05)])
    m.jerry((-h - .14, W * .26, z - .28)); m.jerry((-h - .14, W * .14, z - .28))
    m.box((.16, .7, .32), (-h - .1, -W * .22, z - .3), bev=.03, mat='dark')
    m.roll((-h - .16, 0, z - .02), W * .42, .15)


# ------------------------------------------------------------------ Coalition
def warden():
    m = Model('warden', 'blue')
    L, W = 7.2, 3.6
    h, z = hull(m, L, W, .98, glacis=1.05)
    deck_details(m, h, W, z)
    m.hatch((h - 1.75, .1, z - .02), .3)
    skirts(m, L * .86, W, z - .1, 6, .7)
    m.wheels(6, .34, -2.35, 2.35, W / 2 - .33, .44)
    m.track(-2.35, 2.35, W / 2 - .33, .56, .42, 1.12)
    m.to('turret', (-.1, 0, z))
    t = z + .06
    m.cyl(1.12, .14, (-.1, 0, z + .03), seg=24, mat='metal')
    m.plan([(2.0, .55), (1.75, 1.2), (.2, 1.62), (-1.9, 1.5), (-2.15, 1.25)], t, t + .78, top=.86, shift=-.12, bev=.035, waist=(t + .22, .9))
    m.box((1.0, .75, .16), (1.0, 1.02, t + .72), (0, 6, -14), .02)
    m.box((1.0, .75, .16), (1.0, -1.02, t + .72), (0, 6, 14), .02)
    m.cupola((-.55, -.62, t + .76), .42)
    m.hatch((-.5, .62, t + .77), .32)
    m.mg((-.05, -.62, t + .98), 8, 1.2, True)
    m.box((.42, .46, .42), (.55, .55, t + .95), bev=.03); m.box((.04, .34, .26), (.77, .55, t + .98), bev=0, mat='glass')
    m.cyl(.13, .34, (-.95, 0, t + .95), seg=10, mat='metal')
    m.smoke_pots((1.0, 1.55, t + .42), 1); m.smoke_pots((1.0, -1.55, t + .42), -1)
    m.box((.75, .5, .02), (-1.35, .55, t + .79), bev=0, mat='mark')
    for s in (1, -1):
        m.box((.62, .02, .3), (-1.0, s * 1.535, t + .4), (s * 9, 0, -s * 3.3), 0, 'mark')
    stowage(m, -2.05, 2.5, t + .1)
    m.antenna((-1.75, 1.05, t + .75)); m.antenna((-1.75, -1.05, t + .75), 1.5)
    m.to('gun', (1.75, 0, t + .38))
    m.box((.62, .95, .56), (1.9, 0, t + .38), bev=.05)
    m.barrel((2.1, 0, t + .38), 4.7, .105, brake=False)
    m.cyl(.035, .6, (2.4, .32, t + .42), axis='x', seg=8, mat='metal')
    m.points['muzzle'] = (6.8, 0, t + .38)
    return m


def lynx(name='lynx', side='blue'):
    m = Model(name, side)
    L, W = 6.4, 3.3
    h = L / 2
    m.side_profile([(-h, .5), (h - 1.1, .5), (h, .95), (h - .35, 1.25), (h - 2.0, 1.95), (-h, 1.95)], W - 1.1, bev=.04)
    for s in (1, -1):
        m.side_profile([(-h, 1.05), (h - .3, 1.05), (h - .5, 1.25), (h - 2.0, 1.9), (-h, 1.9)], .56, (0, s * (W / 2 - .28), 0), .03)
        for i in range(5):
            m.box((1.02, .1, .52), (-h + .7 + i * 1.08, s * (W / 2 + .06), 1.28), (s * -4, 0, 0), .03)
        m.lamp((h - .42, s * 1.1, 1.38), .1)
        m.box((1.5, .34, .3), (-1.6, s * 1.35, 2.06), bev=.04, mat='cloth' if s > 0 else 'paint')
    m.box((.1, 1.5, 1.05), (-h - .04, 0, 1.25), (0, -4, 0), .03)
    m.grille((1.0, .95, .05), (h - 2.5, -.55, 1.97), 8)
    m.hatch((h - 2.35, .65, 1.95), .3)
    m.hatch((-2.2, .5, 1.95), .36); m.hatch((-2.2, -.5, 1.95), .36)
    m.jerry((-h - .18, 1.25, 1.3)); m.jerry((-h - .18, -1.25, 1.3))
    m.wheels(6, .32, -2.1, 2.0, W / 2 - .31, .4)
    m.track(-2.1, 2.0, W / 2 - .31, .5, .4, 1.06)
    z = 1.95
    m.to('turret', (-.35, 0, z))
    m.cyl(.95, .12, (-.35, 0, z + .03), seg=22, mat='metal')
    m.plan([(.95, .42), (.7, .82), (-.9, 1.05), (-1.6, .85)], z + .05, z + .7, top=.8, shift=-.08, waist=(z + .2, .9), at=(0, 0, 0))
    m.box((.85, .3, .42), (-.35, 1.12, z + .55), bev=.03); m.cyl(.09, .06, (.09, 1.06, z + .55), axis='x', seg=8, mat='black'); m.cyl(.09, .06, (.09, 1.2, z + .55), axis='x', seg=8, mat='black')
    m.box((.36, .4, .4), (.2, -.45, z + .84), bev=.03); m.box((.04, .3, .24), (.39, -.45, z + .88), bev=0, mat='glass')
    m.hatch((-.7, .3, z + .68), .3)
    m.box((.55, .45, .02), (-1.12, -.25, z + .705), bev=0, mat='mark')
    m.smoke_pots((.55, .85, z + .32), 1, 3); m.smoke_pots((.55, -.85, z + .32), -1, 3)
    m.antenna((-1.35, -.65, z + .66)); 
    m.to('gun', (.8, 0, z + .38))
    m.box((.5, .5, .42), (.85, 0, z + .38), bev=.04)
    for s in (.11, -.11):
        m.lathe([(0, .09), (.8, .08), (.82, .05), (2.5, .045), (2.52, .075), (2.8, .075)], (1.0, s, z + .38), 'x', 10)
    m.points['muzzle'] = (3.8, 0, z + .38)
    return m


# ------------------------------------------------------------------ Dominion
def raider():      # scout car
    m = Model('raider', 'red', camo_scale=.7)
    m.side_profile([(-2.6, .72), (-2.45, .5), (1.9, .5), (2.65, .85), (2.6, 1.15), (1.25, 1.45), (.7, 1.95), (-1.5, 1.95), (-2.55, 1.5)], 1.95, bev=.04, wtop=1.35, zsplit=1.6)
    for s in (1, -1):
        for x in (1.72, -1.6):
            m.cyl(.52, .36, (x, s * 1.02, .52), axis='y', seg=20, bev=.07, mat='rubber')
            m.cyl(.27, .04, (x, s * 1.21, .52), axis='y', seg=12, bev=.01)
            m.cyl(.1, .1, (x, s * 1.23, .52), axis='y', seg=8, bev=.01, mat='metal')
            m.box((1.25, .42, .05), (x, s * 1.03, 1.12), bev=.015); m.box((.4, .42, .05), (x + .75, s * 1.03, .98), (0, 40, 0), .01); m.box((.4, .42, .05), (x - .75, s * 1.03, .98), (0, -40, 0), .01)
        m.box((.62, .05, .34), (.35, s * .86, 1.62), (s * 26, 0, 0), .01, 'glass')
        m.box((.9, .06, .8), (-.2, s * 1.0, 1.05), bev=.02)
        m.jerry((-1.05, s * 1.12, 1.4), 90)
        m.lamp((2.62, s * .68, 1.05), .1)
    m.box((.05, .56, .3), (1.02, .34, 1.73), (0, -48, 0), .01, 'glass'); m.box((.05, .56, .3), (1.02, -.34, 1.73), (0, -48, 0), .01, 'glass')
    m.box((.1, 1.7, .2), (2.7, 0, .74), bev=.03, mat='metal')
    m.cyl(.45, .24, (-2.62, 0, 1.2), axis='x', seg=18, bev=.06, mat='rubber')
    m.roll((-1.95, 0, 1.9), 1.2, .17); m.box((.5, .6, .28), (-1.35, .28, 2.06), bev=.04, mat='cloth')
    m.antenna((-2.1, .7, 1.75))
    m.to('turret', (-.25, 0, 1.95))
    m.cyl(.62, .1, (-.25, 0, 1.98), seg=20, mat='metal')
    m.plan([(.45, .3), (.3, .56), (-.75, .56), (-.95, .35)], 2.0, 2.42, top=.82)
    m.hatch((-.62, 0, 2.42), .24)
    m.box((.4, .4, .02), (-.05, 0, 2.43), bev=0, mat='mark')
    m.to('gun', (.2, 0, 2.2))
    m.lathe([(0, .1), (.35, .1), (.37, .045), (1.7, .04), (1.72, .07), (1.95, .07)], (.15, 0, 2.2), 'x', 10)
    m.points['muzzle'] = (2.1, 0, 2.2)
    return m


def jackal():      # light tank
    m = Model('jackal', 'red', camo_scale=.6)
    L, W = 5.5, 2.95
    h, z = hull(m, L, W, .78, gc=.42, glacis=1.05)
    m.grille((.9, 1.2, .05), (-h + .7, 0, z + .01), 8)
    m.hatch((h - 1.75, .35, z - .04), .27)
    for s in (1, -1):
        m.lamp((h - .85, s * .95, z - .32), .1)
        m.box((1.1, .3, .22), (-.6, s * 1.22, z + .06), bev=.03)
    m.cyl(.24, 1.5, (-h - .22, 0, z - .06), axis='y', seg=14, bev=.03)
    m.wheels(5, .36, -1.7, 1.7, W / 2 - .3, .36)
    m.track(-1.7, 1.7, W / 2 - .3, .46, .44, 1.0)
    m.to('turret', (.1, 0, z))
    m.cyl(.95, .1, (.1, 0, z + .03), seg=22, mat='metal')
    m.lathe([(0, 1.08), (.22, 1.12), (.48, .95), (.64, .62), (.68, .3)], (.05, 0, z + .05), 'z', 14, 'paint')
    m.cupola((-.3, -.4, z + .58), .34); m.hatch((-.25, .42, z + .58), .26)
    m.mg((-.05, -.4, z + .72), 0, .9)
    m.box((.55, .36, .02), (.42, 0, z + .74), (0, 14, 0), 0, 'mark')
    m.roll((-1.02, 0, z + .32), 1.2, .15); m.antenna((-.7, .62, z + .45))
    m.to('gun', (1.0, 0, z + .34))
    m.box((.4, .55, .4), (1.02, 0, z + .34), bev=.06)
    m.barrel((1.15, 0, z + .34), 3.1, .075, brake=True, sleeve=False, evac=.6)
    m.points['muzzle'] = (4.25, 0, z + .34)
    return m


def boar():        # medium tank
    m = Model('boar', 'red')
    L, W = 6.7, 3.45
    h, z = hull(m, L, W, .86, gc=.45, glacis=1.1)
    deck_details(m, h, W, z)
    for s in (1, -1):
        m.cyl(.27, 1.05, (-h - .32, s * .62, z - .02), axis='y', seg=16, bev=.03)
    for i in range(3):
        for j in range(5):
            m.box((.34, .4, .12), (h - .62 - i * .4, -.95 + j * .475, z - .36 + i * .155), (0, 25, 0), .02)
    m.hatch((h - 2.0, 0, z), .28)
    skirts(m, L * .8, W, z - .06, 5, .5, thick=.035)
    m.wheels(6, .36, -2.25, 2.1, W / 2 - .33, .42)
    m.track(-2.25, 2.1, W / 2 - .33, .54, .44, 1.06)
    m.to('turret', (.15, 0, z))
    m.cyl(1.1, .1, (.15, 0, z + .03), seg=24, mat='metal')
    m.lathe([(0, 1.36), (.2, 1.42), (.46, 1.2), (.66, .8), (.72, .4)], (.1, 0, z + .05), 'z', 16, 'paint')
    for i in range(7):                       # reactive bricks round the front
        a = -66 + i * 22
        m.box((.2, .48, .34), (.1 + cos(rad(a)) * 1.42, sin(rad(a)) * 1.42, z + .36), (0, -28, a), .025)
    m.cupola((-.35, -.55, z + .66), .4); m.hatch((-.3, .55, z + .66), .3)
    m.mg((.05, -.55, z + .85), 5, 1.15)
    m.box((.5, .5, .02), (.55, .0, z + .79), (0, 8, 0), 0, 'mark')
    m.box((.55, .5, .36), (1.0, .62, z + .62), (0, 0, 20), .04); m.cyl(.17, .05, (1.29, .73, z + .64), axis='x', seg=12, mat='glass')
    m.roll((-1.42, 0, z + .3), 1.7, .16); m.box((.4, .5, .3), (-1.15, .75, z + .45), (0, 0, 30), .05, 'cloth')
    m.smoke_pots((.6, 1.32, z + .38), 1); m.antenna((-.95, -.9, z + .5))
    m.to('gun', (1.35, 0, z + .36))
    m.box((.5, .62, .46), (1.38, 0, z + .36), bev=.08)
    m.barrel((1.55, 0, z + .36), 4.3, .1, brake=False)
    m.points['muzzle'] = (5.85, 0, z + .36)
    return m


def mammoth(name='mammoth', side='red'):     # heavy tank, twin guns
    m = Model(name, side, camo_scale=.45)
    L, W = 8.4, 4.4
    h, z = hull(m, L, W, 1.2, gc=.5, glacis=1.25)
    deck_details(m, h, W, z)
    skirts(m, L * .88, W, z - .06, 7, .86, era=True, thick=.07)
    m.wheels(7, .38, -3.0, 2.85, W / 2 - .4, .56)
    m.track(-3.0, 2.85, W / 2 - .4, .72, .47, 1.35)
    m.box((1.5, 2.3, .1), (h - 1.05, 0, z - .52), (0, 34, 0), .02)
    m.to('turret', (-.35, 0, z))
    m.cyl(1.5, .14, (-.35, 0, z + .04), seg=28, mat='metal')
    t = z + .08
    m.plan([(2.0, .8), (1.7, 1.55), (.1, 1.98), (-2.3, 1.85), (-2.65, 1.4)], t, t + 1.0, top=.84, shift=-.15, bev=.04, waist=(t + .3, .9))
    for s in (1, -1):
        for i in range(4):
            m.box((.52, .14, .5), (1.05 - i * .62, s * (1.68 + (i > 0) * .1), t + .42), (s * 12, 0, -s * (14 if i < 2 else 3)), .025)
        for i in range(3):                   # missile tubes on the cheeks
            pass
        m.box((1.35, .42, .55), (-1.35, s * 1.95, t + .85), (0, -8, 0), .03)
        for a in range(2):
            for b in range(2):
                m.cyl(.1, .05, (-.67, s * 1.95 + (a - .5) * .22, t + .83 + (b - .5) * .25), axis='x', seg=10, mat='black')
        m.smoke_pots((1.3, s * 1.6, t + .55), s)
    m.cupola((-.9, -.75, t + .98), .46); m.hatch((-.85, .7, t + .98), .34)
    m.mg((-.4, -.75, t + 1.2), 0, 1.3, True)
    m.box((.8, .8, .02), (-1.75, 0, t + 1.01), bev=0, mat='mark')
    stowage(m, -2.55, 2.7, t + .15, 4); m.antenna((-2.1, 1.3, t + .95), 2.2); m.antenna((-2.1, -1.3, t + .95), 1.7)
    m.to('gun', (1.7, 0, t + .48))
    m.box((.75, 1.65, .68), (1.85, 0, t + .48), bev=.06)
    for s in (.42, -.42):
        m.barrel((2.1, s, t + .48), 4.5, .115, brake=True)
    m.points['muzzle'] = (6.6, .42, t + .48); m.points['muzzle2'] = (6.6, -.42, t + .48)
    return m


def hailstorm(name='hailstorm', side='red'):   # rocket artillery truck
    m = Model(name, side, camo_scale=.6)
    m.box((6.6, 1.0, .32), (-.3, 0, .95), bev=.03, mat='dark')
    for s in (1, -1):
        for x in (2.15, -1.25, -2.5):
            m.cyl(.55, .4, (x, s * 1.05, .55), axis='y', seg=20, bev=.07, mat='rubber')
            m.cyl(.29, .04, (x, s * 1.26, .55), axis='y', seg=12, bev=.01)
        m.box((1.35, .46, .05), (2.15, s * 1.06, 1.22), bev=.015); m.box((2.7, .46, .05), (-1.9, s * 1.06, 1.22), bev=.015)
        m.box((.95, .5, .5), (.45, s * 1.0, .85), bev=.05)
    m.side_profile([(1.15, 1.0), (3.25, 1.0), (3.3, 1.55), (2.75, 1.72), (2.45, 2.45), (1.15, 2.5)], 2.2, bev=.05, wtop=1.95, zsplit=2.0)
    m.box((.04, .85, .52), (2.68, .5, 2.06), (0, -22, 0), .01, 'glass'); m.box((.04, .85, .52), (2.68, -.5, 2.06), (0, -22, 0), .01, 'glass')
    for s in (1, -1):
        m.box((.7, .03, .45), (1.85, s * 1.055, 2.05), (s * 7, 0, 0), .01, 'glass'); m.lamp((3.32, s * .8, 1.25), .11)
    m.box((.12, 2.2, .26), (3.4, 0, .92), bev=.03, mat='metal')
    m.box((3.9, 2.25, .12), (-1.55, 0, 1.36), bev=.02)
    m.box((.5, .5, .02), (1.8, 0, 2.5), bev=0, mat='mark')
    m.cyl(.4, .3, (.85, .55, 1.75), axis='x', seg=16, bev=.06, mat='rubber')
    m.to('turret', (-1.9, 0, 1.42))
    m.cyl(.75, .3, (-1.9, 0, 1.55), seg=18, mat='metal')
    for s in (1, -1):
        m.box((1.2, .12, .75), (-1.95, s * .78, 1.95), bev=.03)
    m.to('gun', (-2.3, 0, 2.15))
    m.box((2.9, 1.72, .1), (-1.4, 0, 2.0), bev=.02, mat='metal')
    for r in range(4):
        for c in range(8):
            y, zz = -.76 + c * .217, 2.14 + r * .2
            m.cyl(.095, 2.95, (-1.38, y, zz), axis='x', seg=8)
            m.cyl(.072, .02, (.105, y, zz), axis='x', seg=8, mat='black')
    for x in (-2.5, -1.4, -.3):
        m.box((.1, 1.86, .95), (x, 0, 2.43), bev=.02, mat='metal')
    m.points['muzzle'] = (.3, 0, 2.45)
    return m


def vulture(name='vulture', side='red'):     # attack helicopter
    m = Model(name, side, mud=.0, camo_scale=.5)
    m.side_profile([(3.7, .95), (4.0, 1.25), (3.55, 1.6), (2.7, 1.95), (1.8, 2.45), (.6, 2.7), (-1.6, 2.65), (-2.6, 2.1), (-2.5, 1.45), (-1.2, .75), (2.6, .6)], 1.5, bev=.12, wtop=1.15, zsplit=1.8)
    m.side_profile([(3.35, 1.68), (2.72, 2.0), (2.2, 2.35), (2.1, 1.9), (3.2, 1.55)], .92, bev=.05, mat='glass')
    m.side_profile([(1.95, 2.42), (1.25, 2.85), (.5, 2.86), (.4, 2.4)], .95, bev=.05, mat='glass')
    m.lathe([(0, .62), (.8, .5), (4.8, .2), (5.1, .12)], (-2.2, 0, 1.95), rot=(0, -93, 0), mat='paint')
    m.side_profile([(-6.4, 1.95), (-7.5, 3.45), (-7.95, 3.45), (-7.4, 1.85)], .14, bev=.03)
    m.box((.75, 2.1, .08), (-6.6, 0, 2.15), bev=.02)
    m.cyl(.85, .03, (-7.45, .2, 3.05), axis='y', seg=20, mat='dark')
    for s in (1, -1):
        m.cyl(.36, 1.9, (-.6, s * .72, 2.62), axis='x', seg=14, r2=.28, bev=.04)
        m.cyl(.27, .05, (.36, s * .72, 2.62), axis='x', seg=12, mat='black')
        m.cyl(.2, .3, (-1.7, s * .85, 2.62), seg=10, mat='dark', rot=(0, 90, s * -25))
        m.box((1.0, 1.75, .12), (-.35, s * 1.55, 1.55), (s * 9, 0, 0), .03)
        for y in (1.35, 2.05):
            m.cyl(.25, 1.3, (-.2, s * y, 1.2), axis='x', seg=12, bev=.05, mat='metal'); m.cyl(.2, .03, (.46, s * y, 1.2), axis='x', seg=12, mat='black')
        m.box((.1, .1, .75), (1.4, s * .75, .45), (s * 14, 0, 0), .01, 'metal'); m.cyl(.24, .16, (1.4, s * .88, .24), axis='y', seg=12, bev=.03, mat='rubber')
        m.box((.6, .02, .4), (-3.6, s * .43, 2.0), bev=0, mat='mark')
    m.cyl(.2, .5, (-.35, 0, 2.95), seg=10, mat='metal'); m.box((1.1, .7, .3), (-.5, 0, 2.8), bev=.1)
    m.to('turret', (3.1, 0, .72))
    m.ball(.27, (3.1, 0, .66), mat='metal')
    m.to('gun', (3.1, 0, .6))
    for i in range(3):
        m.cyl(.03, 1.0, (3.7, .05 * cos(i * 2.1), .58 + .05 * sin(i * 2.1)), axis='x', seg=6, mat='metal')
    m.points['muzzle'] = (4.2, 0, .58)
    m.to('rotor', (-.35, 0, 3.2))
    m.cyl(.24, .18, (-.35, 0, 3.2), seg=12, mat='metal')
    for i in range(5):
        a = i * 72
        m.box((5.2, .3, .035), (-.35 + cos(rad(a)) * 2.85, sin(rad(a)) * 2.85, 3.22), (6, 0, a), 0, 'dark')
    return m


def wasp():        # attack drone
    m = Model('wasp', 'red', size=512, mud=0, camo=0)
    m.box((.62, .26, .14), (0, 0, .2), bev=.03, mat='dark'); m.box((.4, .16, .1), (-.02, 0, .32), bev=.02, mat='cloth')
    m.lathe([(0, .02), (.05, .07), (.35, .09), (.5, .09), (.55, .03)], (-.05, 0, .06), 'x', 10, 'mark')
    m.box((.1, .12, .1), (.35, 0, .2), bev=.02, mat='glass')
    for sx in (1, -1):
        for sy in (1, -1):
            a = 45 if sx * sy > 0 else -45
            m.box((.72, .05, .04), (sx * .3, sy * .3, .2), (0, 0, a), .005, 'metal')
            m.cyl(.05, .1, (sx * .55, sy * .55, .25), seg=8, mat='metal')
            m.cyl(.3, .012, (sx * .55, sy * .55, .32), seg=16, mat='dark')
    return m


def goliath():     # siege tank boss
    m = Model('goliath', 'red', camo_scale=.35)
    L, W = 11.5, 5.6
    h, z = hull(m, L, W, 1.55, gc=.6, glacis=1.5)
    deck_details(m, h, W, z)
    skirts(m, L * .88, W, z - .05, 9, 1.1, era=True, thick=.09)
    m.wheels(8, .46, -4.2, 4.0, W / 2 - .48, .7)
    m.track(-4.2, 4.0, W / 2 - .48, .9, .56, 1.75)
    m.box((.25, W + .3, 1.25), (h + .75, 0, 1.05), (0, 14, 0), .05, 'metal')      # dozer blade
    for s in (1, -1):
        m.box((1.6, .25, .3), (h + .1, s * 1.6, 1.1), (0, 12, 0), .03, 'metal')
        m.box((.3, 1.1, .3), (h + .86, s * 1.9, 1.35), (0, 14, 0), .02, 'mark')
    m.to('turret', (-1.2, 0, z))
    t = z + .1
    m.cyl(2.1, .18, (-1.2, 0, z + .06), seg=32, mat='metal')
    m.plan([(1.7, 1.3), (1.2, 2.15), (-3.6, 2.2), (-4.3, 1.7)], t, t + 1.75, top=.8, shift=-.2, bev=.05, waist=(t + .5, .93))
    for s in (1, -1):
        for i in range(5):
            m.box((.7, .16, .8), (.3 - i * .85, s * 2.18, t + .72), (s * 14, 0, 0), .03)
        m.smoke_pots((1.0, s * 2.0, t + 1.0), s, 5)
    m.cupola((-2.0, -1.0, t + 1.73), .5); m.hatch((-2.0, .95, t + 1.73), .4); m.mg((-1.5, -1.0, t + 1.95), 0, 1.4, True); m.mg((-1.2, 1.1, t + 1.75), 12, 1.4, True)
    m.box((1.2, 1.2, .02), (-3.0, 0, t + 1.76), bev=0, mat='mark')
    stowage(m, -4.2, 3.0, t + .3, 7); stowage(m, -4.2, 3.0, t + .95, 9)
    m.antenna((-3.4, 1.4, t + 1.7), 3); m.antenna((-3.4, -1.4, t + 1.7), 2.4)
    m.to('gun', (1.2, 0, t + .85))
    m.box((1.1, 1.5, 1.2), (1.5, 0, t + .85), bev=.1)
    m.lathe([(0, .52), (.9, .5), (.95, .36), (2.6, .34), (2.65, .42), (3.4, .42), (3.45, .3), (5.6, .28), (5.62, .46), (6.0, .48), (6.02, .32), (6.15, .32), (6.17, .46), (6.6, .44)], (1.9, 0, t + .85), 'x', 18, 'paint')
    m.cyl(.23, .03, (8.51, 0, t + .85), axis='x', seg=16, mat='black')
    m.points['muzzle'] = (8.6, 0, t + .85)
    return m


def colossus():    # land battleship, final boss
    m = Model('colossus', 'red', size=1536, camo_scale=.28)
    L, W = 19, 9.4
    h = L / 2
    m.side_profile([(-h, 1.0), (h - 2.2, 1.0), (h, 2.0), (h - .6, 2.6), (h - 3.2, 3.4), (-h + .8, 3.4), (-h - .2, 2.7)], W - 3.4, bev=.06)
    for s in (1, -1):
        m.side_profile([(-h - .1, 2.2), (h - .2, 2.2), (h - .9, 2.75), (h - 2.6, 3.2), (-h + .2, 3.2)], 1.9, (0, s * (W / 2 - .95), 0), .05)
        for i in range(11):
            m.box((1.5, .12, 1.3), (-h + 1.2 + i * 1.62, s * (W / 2 + .06), 1.95), (s * -3, 0, 0), .03)
            m.box((.62, .16, .55), (-h + 1.0 + i * 1.62, s * (W / 2 + .18), 2.35), bev=.03); m.box((.62, .16, .55), (-h + 1.7 + i * 1.62, s * (W / 2 + .18), 2.35), bev=.03)
        for i in range(3):
            m.lamp((h - .35, s * (2.6 + i * .5), 2.55), .16)
        m.box((3.2, .9, .7), (-3.0, s * 3.7, 3.45), bev=.06); m.box((1.6, .7, .5), (3.4, s * 3.8, 3.4), bev=.05, mat='cloth')
        m.cyl(.32, 1.5, (-h + 1.1, s * 2.0, 4.0), seg=14, bev=.03, mat='metal'); m.cyl(.24, .03, (-h + 1.1, s * 2.0, 4.77), seg=12, mat='black')
        m.box((2.4, .05, .9), (-5.8, s * (W / 2 + .28), 1.9), bev=0, mat='mark')
        m.wheels(1 + 1, .01, 0, 0.1, .1, .01) if False else None
    m.wheels(10, .62, -7.4, 6.8, W / 2 - .95, 1.3)
    m.track(-7.4, 6.8, W / 2 - .95, 1.6, .74, 2.35, pitch=.8)
    m.box((.35, W * .8, 1.5), (h + .5, 0, 1.4), (0, 16, 0), .06, 'metal')
    m.grille((2.2, 2.6, .1), (-h + 2.6, 0, 3.43), 12); 
    # bridge
    m.plan([(-3.6, 1.5), (-4.0, 2.1), (-6.6, 2.1), (-7.0, 1.6)], 3.4, 5.6, top=.88, shift=-.6, bev=.06)
    m.box((.06, 2.6, .4), (-3.62, 0, 5.05), (0, -8, 0), .01, 'glass')
    for s in (1, -1):
        m.box((1.6, .05, .36), (-5.2, s * 1.93, 5.05), (s * 5, 0, 0), .01, 'glass')
    m.cyl(.1, 2.6, (-6.0, .7, 6.8), seg=8, mat='metal'); m.box((.08, 1.9, .9), (-6.0, .7, 7.3), (0, -12, 20), .02, 'metal'); m.antenna((-6.3, -1.0, 5.5), 3.6); m.antenna((-5.4, -1.2, 5.5), 2.8)
    m.box((1.6, 1.6, .02), (-5.75, 0, 5.62), bev=0, mat='mark')
    for y, x in ((3.6, 1.0), (-3.6, 1.0), (3.4, -7.4), (-3.4, -7.4)):
        m.cyl(.5, .4, (x, y, 3.4), seg=16, bev=.04); m.mg((x, y, 3.55), 25 if y > 0 else -25, 1.6, True)
    def turret(part, x, zb):
        m.to(part, (x, 0, zb))
        m.cyl(2.0, .3, (x, 0, zb + .1), seg=30, mat='metal')
        m.plan([(2.0, 1.2), (1.6, 2.0), (-1.7, 2.1), (-2.5, 1.4)], zb + .2, zb + 1.7, at=(x, 0, 0), top=.82, shift=-.1, bev=.05, waist=(zb + .6, .92))
        m.cupola((x - 1.0, -.9, zb + 1.68), .5); m.hatch((x - 1.0, .8, zb + 1.68), .4)
        m.box((1.0, 1.0, .02), (x + .2, 0, zb + 1.71), bev=0, mat='mark')
        for s in (1, -1):
            for i in range(3):
                m.box((.75, .16, .75), (x + .9 - i * .9, s * 2.02, zb + .85), (s * 13, 0, 0), .03)
    turret('turret', 3.0, 3.4)
    m.to('gun', (4.8, 0, 4.35)); m.box((.9, 2.3, .95), (5.0, 0, 4.35), bev=.08)
    for s in (.62, -.62):
        m.barrel((5.3, s, 4.35), 5.6, .19, brake=True)
    m.points['muzzle'] = (10.9, .62, 4.35); m.points['muzzle2'] = (10.9, -.62, 4.35)
    turret('turret2', -1.4, 4.5)
    m.to('hull'); m.cyl(1.9, 1.2, (-1.4, 0, 3.95), seg=26, bev=.05)
    m.to('gun2', (.4, 0, 5.45)); m.box((.9, 2.3, .95), (.6, 0, 5.45), bev=.08)
    for s in (.62, -.62):
        m.barrel((.9, s, 5.45), 4.6, .17, brake=True)
    return m


# ------------------------------------------------------------------ Emplacements
def mgnest():
    m = Model('mgnest', 'blue', camo=0)
    m.cyl(1.75, .06, (0, 0, .02), seg=20, mat='earth')
    m.sandbag_ring(1.75, 4, (-158, 158)); m.sandbag_ring(2.15, 2, (-120, 120))
    for i in range(4):
        m.bag((-1.5 + i * .1, 1.75 + (i % 2) * .1, .12 + i * .02), i * 20)
    m.box((.7, .35, .32), (-.95, .85, .2), (0, 0, 25), .03); m.box((.7, .35, .32), (-1.0, -.8, .2), (0, 0, -15), .03); m.box((.5, .3, .28), (-.95, .85, .5), (0, 0, 10), .03, 'cloth')
    m.box((.4, .4, .02), (-1.0, -.8, .37), (0, 0, -15), 0, 'mark')
    m.to('turret', (0, 0, .5))
    for a in (60, 180, 300):
        m.box((.62, .06, .06), (cos(rad(a)) * .28, sin(rad(a)) * .28, .32), (0, 38, a), .01, 'metal')
    m.cyl(.07, .7, (0, 0, .62), seg=10, mat='metal')
    m.box((.06, 1.25, .75), (.55, 0, 1.12), (0, -9, 0), .02); m.box((.07, .34, .4), (.56, 0, 1.12), (0, -9, 0), .02, 'dark')
    m.to('gun', (0, 0, 1.05))
    for s in (.13, -.13):
        m.box((.85, .13, .18), (.1, s, 1.1), bev=.015, mat='metal')
        m.lathe([(0, .055), (.55, .055), (.57, .032), (1.05, .03), (1.07, .05), (1.25, .05)], (.5, s, 1.12), 'x', 8)
    m.box((.32, .22, .28), (.05, .33, 1.05), bev=.02, mat='cloth'); m.box((.32, .22, .28), (.05, -.33, 1.05), bev=.02, mat='cloth')
    m.points['muzzle'] = (1.75, 0, 1.12)
    return m


def atgun():
    m = Model('atgun', 'blue')
    m.cyl(2.3, .06, (-.2, 0, .02), seg=24, mat='earth')
    m.sandbag_ring(2.35, 3, (-100, 100)); m.sandbag_ring(2.75, 1, (-75, 75))
    m.box((1.0, .5, .42), (-2.0, 1.4, .24), (0, 0, 30), .03, 'wood'); m.box((1.0, .5, .42), (-1.9, -1.5, .24), (0, 0, -20), .03, 'wood')
    for i in range(5):
        m.lathe([(0, .07), (.55, .07), (.6, .045), (.85, .01)], (-2.35 + i * .02, 1.15 + i * .15, .52), 'x', 8, 'coil')
    m.box((.5, .5, .02), (-1.9, -1.5, .46), (0, 0, -20), 0, 'mark')
    m.to('turret', (0, 0, .5))
    for s in (1, -1):
        m.box((2.9, .16, .2), (-1.35, s * .55, .42), (0, -6, s * -13), .02)
        m.cyl(.48, .22, (.1, s * .98, .5), axis='y', seg=18, bev=.05, mat='rubber'); m.cyl(.28, .05, (.1, s * 1.11, .5), axis='y', seg=12)
    m.box((.7, 1.5, .26), (.1, 0, .62), bev=.04, mat='metal')
    for s in (1, -1):
        m.box((.06, .98, 1.15), (.48, s * .72, 1.15), (0, -14, s * 14), .02)
    m.box((.06, 1.0, .4), (.52, 0, 1.62), (0, -14, 0), .02)
    m.to('gun', (.1, 0, 1.12))
    m.box((1.1, .42, .4), (-.15, 0, 1.12), bev=.04, mat='metal'); m.cyl(.09, 1.3, (.75, 0, 1.36), axis='x', seg=10)
    m.barrel((.35, 0, 1.12), 4.1, .085, brake=True, sleeve=False, evac=0)
    m.points['muzzle'] = (4.45, 0, 1.12)
    return m


def howitzer():
    m = Model('howitzer', 'blue')
    m.cyl(2.9, .08, (0, 0, .03), seg=26, mat='earth')
    m.sandbag_ring(3.0, 3, (20, 340)); m.sandbag_ring(3.4, 1, (40, 320))
    for k, (x, y, a) in enumerate(((-2.0, 1.4, 20), (-2.0, -1.5, -25), (-2.1, 1.4, 14))):
        m.box((1.1, .55, .42), (x, y, .26 + (k == 2) * .44), (0, 0, a), .03, 'wood')
    for i in range(6):
        m.lathe([(0, .1), (.42, .1), (.56, .06), (.68, .01)], (-1.35 + (i % 3) * .26, -1.95 + (i // 3) * .26, .1), 'z', 10, 'coil')
    m.to('turret', (0, 0, .4))
    m.cyl(1.35, .16, (0, 0, .2), seg=26, bev=.03, mat='metal')
    for s in (1, -1):
        m.side_profile([(-1.0, .3), (.9, .3), (.55, 1.6), (.1, 1.85), (-.4, 1.5)], .14, (0, s * .5, 0), .02)
        m.box((.08, .85, 1.1), (.85, s * .82, 1.15), (0, -16, s * 10), .02)
    m.box((.55, .5, .08), (-1.2, 0, .5), bev=.02, mat='metal')
    m.box((.45, .45, .02), (.84, .8, 1.35), (0, 74, 10), 0, 'mark')
    m.to('gun', (.05, 0, 1.55))
    m.box((1.35, .62, .6), (-.35, 0, 1.55), bev=.05, mat='metal')
    m.cyl(.13, 2.1, (.95, 0, 1.92), axis='x', seg=12); m.cyl(.1, 1.8, (.85, 0, 1.2), axis='x', seg=12, mat='steel')
    m.lathe([(0, .25), (.7, .24), (.75, .19), (3.0, .16), (3.02, .28), (3.2, .3), (3.22, .2), (3.32, .2), (3.34, .3), (3.6, .27)], (.3, 0, 1.55), 'x', 16, 'paint')
    m.cyl(.12, .02, (3.91, 0, 1.55), axis='x', seg=12, mat='black')
    m.points['muzzle'] = (3.95, 0, 1.55)
    return m


def sam():
    m = Model('sam', 'blue')
    m.box((3.9, 3.9, .3), (0, 0, .12), bev=.06, mat='concrete')
    for s in (1, -1):
        for x in (1.75, -1.75):
            m.box((.5, .5, .12), (x, s * 1.75, .3), bev=.02, mat='yellow')
    m.box((1.15, .8, .95), (-1.35, 1.2, .72), bev=.04); m.grille((.7, .5, .05), (-1.35, 1.2, 1.21), 6)
    m.cable([(-1.0, .85, .35), (-.5, .5, .34), (0, .2, .4)], .05, 'dark')
    m.to('turret', (0, 0, .3))
    m.cyl(1.0, .3, (0, 0, .42), seg=22, bev=.04, mat='metal'); m.box((1.4, .9, .55), (-.1, 0, .85), bev=.05)
    for s in (1, -1):
        m.side_profile([(-.6, .9), (.6, .9), (.35, 1.95), (-.35, 1.95)], .14, (0, s * .5, 0), .02)
    m.cyl(.07, 1.3, (-.95, 0, 1.6), seg=8, mat='metal'); m.box((.1, 1.0, .6), (-.95, 0, 2.35), (0, -12, 0), .03)
    m.to('gun', (0, 0, 1.75))
    m.box((1.0, 1.0, .3), (0, 0, 1.75), bev=.04, mat='metal')
    for s in (1, -1):
        for k in (0, 1):
            m.box((2.7, .46, .46), (.25, s * .82, 1.55 + k * .5), bev=.035)
            m.cyl(.16, .03, (1.61, s * .82, 1.55 + k * .5), axis='x', seg=12, mat='white'); m.cyl(.09, .05, (1.62, s * .82, 1.55 + k * .5), axis='x', seg=10, mat='mark')
            m.cyl(.17, .03, (-1.11, s * .82, 1.55 + k * .5), axis='x', seg=12, mat='black')
        m.box((.5, .02, .3), (.3, s * 1.06, 1.8), bev=0, mat='mark')
    m.points['muzzle'] = (1.7, .82, 1.8); m.points['muzzle2'] = (1.7, -.82, 1.8)
    return m


def rail():
    m = Model('rail', 'blue')
    m.plan([(2.6, 1.3), (1.3, 2.6), (-1.3, 2.6), (-2.6, 1.3)], 0, .6, top=.9, bev=.06, mat='concrete')
    for i in range(8):
        a = rad(i * 45)
        m.box((.5, .5, .4), (cos(a) * 1.95, sin(a) * 1.95, .72), (0, 0, math.degrees(a)), .03, 'yellow' if i % 2 else 'metal')
    m.box((1.1, 1.6, 1.0), (-2.2, 0, .95), bev=.05); m.grille((.8, 1.2, .05), (-2.2, 0, 1.47), 7)
    m.cable([(-1.7, .5, .8), (-1.2, .5, .7), (-.6, .3, .9)], .08, 'dark'); m.cable([(-1.7, -.5, .8), (-1.2, -.5, .7), (-.6, -.3, .9)], .08, 'dark')
    m.to('turret', (0, 0, .6))
    m.cyl(1.35, .35, (0, 0, .78), seg=26, bev=.04, mat='metal')
    m.plan([(1.5, .75), (.9, 1.25), (-1.3, 1.25), (-1.7, .85)], .95, 2.0, top=.8, bev=.05)
    for s in (1, -1):
        for i in range(3):
            m.cyl(.2, .5, (-.9 + i * .5, s * 1.22, 1.55), axis='z', seg=12, bev=.03, mat='coil')
        m.box((.6, .02, .4), (.4, s * 1.09, 1.5), (s * 11, 0, 0), 0, 'mark')
    m.hatch((-.8, 0, 2.0), .3); m.antenna((-1.3, .7, 1.95), 1.6)
    m.to('gun', (.6, 0, 1.55))
    m.box((1.2, .9, .7), (1.0, 0, 1.55), bev=.06, mat='metal')
    for s in (1, -1):
        m.box((4.9, .16, .4), (3.7, s * .22, 1.55), bev=.03)
        m.box((4.7, .05, .12), (3.7, s * .11, 1.55), bev=0, mat='coil')
    for i in range(7):
        m.box((.16, .8, .66), (1.9 + i * .66, 0, 1.55), bev=.03, mat='metal')
        m.box((.05, .82, .2), (1.9 + i * .66, 0, 1.55), bev=0, mat='screen')
    m.points['muzzle'] = (6.2, 0, 1.55)
    return m


def barricade():
    m = Model('barricade', 'none', size=512, camo=0)
    for i in range(3):
        y = -1.9 + i * 1.9
        x = .12 * (i % 2)
        m.plan([(.42, .92), (-.42, .92)], 0, .28, at=(x, y, 0), top=.98, bev=.02, mat='concrete')
        m.plan([(.4, .9), (-.4, .9)], .28, .5, at=(x, y, 0), top=.55, bev=.02, mat='concrete')
        m.plan([(.22, .88), (-.22, .88)], .5, 1.15, at=(x, y, 0), top=.8, bev=.03, mat='concrete')
        m.box((.1, .5, .16), (x + .2, y, .85), (0, -4, 0), .01, 'yellow')
    for a, (x, y) in ((0, (1.25, -1.2)), (50, (1.3, 1.2))):    # steel hedgehogs out front
        for r in ((45, 0, a), (-45, 0, a + 60), (0, 52, a + 25)):
            m.box((.13, .13, 1.7), (x, y, .55), r, .01, 'metal')
    for i in range(26):                                         # wire coils
        t = i / 25
        a = t * 2 * pi * 9
        if i:
            pass
    pts = [(.62 + .28 * cos(t * 2 * pi * 11), -2.7 + 5.4 * t, .34 + .28 * sin(t * 2 * pi * 11)) for t in [i / 99 for i in range(100)]]
    m.cable(pts, .014, 'metal')
    return m


def mine():
    m = Model('mine', 'none', size=512, camo=0)
    m.lathe([(0, .3), (.06, .34), (.12, .32), (.15, .2), (.18, .18)], (0, 0, 0), 'z', 16, 'cloth')
    m.cyl(.12, .04, (0, 0, .19), seg=12, mat='mark')
    return m


def depot():
    m = Model('depot', 'blue')
    m.box((6.4, 5.4, .16), (0, 0, .05), bev=.04, mat='concrete')
    for i, (x, y, c) in enumerate(((-1.35, 1.35, 'paint'), (-1.35, -1.25, 'cloth'))):      # shipping containers
        m.box((3.1, 2.0, 1.9), (x, y, 1.1), bev=.04, mat=c)
        for k in range(12):
            for s in (1, -1):
                m.box((.1, .06, 1.6), (x - 1.4 + k * .255, y + s * 1.01, 1.1), bev=0, mat=c)
        m.box((.05, 1.8, 1.7), (x + 1.56, y, 1.1), bev=.02, mat=c); m.cyl(.03, 1.6, (x + 1.62, y + .3, 1.1), seg=6, mat='metal'); m.cyl(.03, 1.6, (x + 1.62, y - .3, 1.1), seg=6, mat='metal')
    m.box((1.2, 1.2, .02), (-1.35, 1.35, 2.07), bev=0, mat='mark')
    r = random.Random(5)
    for gx in range(3):
        for gy in range(3):
            for gz in range(r.choice((1, 2, 2))):
                m.box((.78, .7, .6), (1.15 + gx * .85, -1.7 + gy * .85, .44 + gz * .62), (0, 0, r.uniform(-7, 7)), .025, r.choice(('wood', 'wood', 'paint')))
    for i in range(5):
        m.cyl(.29, .9, (1.1 + (i % 3) * .62, 1.55 + (i // 3) * .62, .58), seg=14, bev=.02, mat='paint' if i % 2 else 'mark')
    m.cyl(.06, 4.2, (-2.95, 0, 2.1), seg=8, mat='metal'); m.box((.35, .5, .3), (-2.8, 0, 4.1), (0, 25, 0), .03, 'metal'); m.box((.04, .4, .22), (-2.62, 0, 4.02), (0, 25, 0), 0, 'lamp')
    for i in range(7):
        m.box((3.3, .35, .05), (-1.35, -2.2 + i * .33, 2.14 + .05 * sin(i)), (sin(i * 2) * 6, 0, 0), .01, 'net')
    return m


def command():     # headquarters
    m = Model('command', 'blue', size=1536)
    m.box((13, 12, .25), (0, 0, .05), bev=.08, mat='concrete')
    m.plan([(4.4, 3.0), (3.4, 4.0), (-3.6, 4.0), (-4.6, 3.0)], .1, 2.7, top=.9, bev=.08, mat='concrete')
    m.box((6.6, 6.0, .3), (-.2, 0, 2.8), bev=.06, mat='concrete')
    for y in (-1.9, 0, 1.9):
        m.box((.6, 1.25, .34), (4.0, y, 1.75), (0, -9, 0), .02, 'black'); m.box((.75, 1.6, .16), (4.05, y, 2.02), (0, -4, 0), .03, 'concrete')
    m.box((.2, 1.7, 2.0), (-4.3, 0, 1.1), (0, 6, 0), .03, 'metal'); m.box((.9, 2.3, .25), (-4.5, 0, 2.25), bev=.04, mat='concrete')
    m.plan([(1.7, 1.3), (1.2, 1.8), (-1.7, 1.8), (-2.0, 1.3)], 2.95, 4.6, at=(-.6, -.6, 0), top=.92, bev=.06)
    m.box((.08, 2.4, .5), (1.02, -.6, 4.0), (0, -4, 0), .01, 'glass')
    for s in (1, -1):
        m.box((2.4, .08, .5), (-.8, -.6 + s * 1.71, 4.0), (s * 4, 0, 0), .01, 'glass')
    m.box((2.6, 2.6, .02), (-.85, -.6, 4.62), bev=0, mat='mark')
    # mast and dish
    for s in (0, 120, 240):
        m.cyl(.06, 7, (-2.4 + cos(rad(s)) * .35, 2.0 + sin(rad(s)) * .35, 6.3), seg=6, mat='metal')
    for i in range(9):
        z = 3.1 + i * .78
        p = [(-2.4 + cos(rad(s + (i % 2) * 120)) * .35, 2.0 + sin(rad(s + (i % 2) * 120)) * .35, z + k * .78) for k, s in ((0, 0), (1, 120))]
        m.cable(p, .035); p = [(-2.4 + cos(rad(s + 120 + (i % 2) * 120)) * .35, 2.0 + sin(rad(s + 120 + (i % 2) * 120)) * .35, z + k * .78) for k, s in ((0, 0), (1, 120))]
        m.cable(p, .035)
    m.lathe([(0, .1), (.1, .55), (.3, .95), (.5, 1.2), (.52, 1.16), (.32, .9), (.14, .5)], (-1.9, 2.0, 6.6), rot=(0, 70, 25), seg=20, mat='white'); m.antenna((-2.4, 2.0, 9.7), 2.6, 0)
    m.mg((2.2, 2.0, 2.95), 0, 1.4, True); m.sandbag_ring(1.0, 2, (-120, 120), (2.2, 2.0, 2.95))
    m.sandbag_ring(1.0, 2, (-120, 120), (2.2, -2.4, 2.95)); m.mg((2.2, -2.4, 2.95), 0, 1.4, True)
    for s in (1, -1):                                             # blast walls
        for i in range(4):
            m.plan([(.42, .92), (-.42, .92)], .1, 1.5, at=(5.6 - i * .02, s * (1.6 + i * 1.95) if False else -4.6 + (i + (s > 0) * 0) * 3.05, 0), top=.7, bev=.04, mat='concrete') if s > 0 else None
        m.sandbag_ring(2.2, 4, (-70, 70), (3.6, s * 4.6, .1))
        m.box((2.0, .9, .9), (-2.0, s * 5.0, .6), bev=.04, mat='wood' if s > 0 else 'paint'); m.box((1.0, .8, .7), (-.3, s * 5.1, .5), (0, 0, 12), .03, 'wood')
        for i in range(3):
            m.cyl(.3, .92, (-4.6 + i * .66, s * 5.1, .62), seg=14, bev=.02, mat='mark' if i == 1 else 'paint')
    m.box((1.4, 1.1, .8), (-3.0, -2.2, 3.3), bev=.05, mat='metal'); m.grille((1.0, .8, .05), (-3.0, -2.2, 3.72), 7)
    m.box((.08, 1.7, 1.0), (4.42, 0, .9), (0, -10, 0), 0, 'mark') if False else None
    return m


def falcon():      # strike jet, seen in fly-bys
    m = Model('falcon', 'blue', size=512, mud=0, camo=0)
    m.lathe([(0, .05), (.6, .32), (2.2, .62), (6.5, .85), (10.5, .7), (11.8, .5)], (6.2, 0, 0), rot=(0, -90, 0), mat='steel', seg=14)
    m.ball(1, (3.4, 0, .55), (1.4, .42, .42), 'glass')
    for s in (1, -1):
        m.side_profile([(0, 0)] * 0 or [(2.0, 0), (-3.2, 0), (-3.0, .12), (1.6, .12)], .1, (0, 0, 0)) if False else None
        bm = bmesh.new()
        v = [bm.verts.new(p) for p in ((2.0, s * .6, 0), (-1.6, s * 4.6, 0), (-3.0, s * 4.6, 0), (-3.0, s * .6, 0), (2.0, s * .6, .14), (-1.6, s * 4.6, .05), (-3.0, s * 4.6, .05), (-3.0, s * .6, .14))]
        for f in ((0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)):
            bm.faces.new([v[i] for i in f])
        m._emit(bm, 'steel')
        bm = bmesh.new()
        v = [bm.verts.new(p) for p in ((-3.9, s * .5, 0), (-5.4, s * 2.3, 0), (-6.1, s * 2.3, 0), (-5.6, s * .5, 0), (-3.9, s * .5, .1), (-5.4, s * 2.3, .05), (-6.1, s * 2.3, .05), (-5.6, s * .5, .1))]
        for f in ((0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)):
            bm.faces.new([v[i] for i in f])
        m._emit(bm, 'steel')
        m.side_profile([(-3.2, .4), (-4.6, 2.4), (-5.4, 2.4), (-5.2, .4)], .09, (0, s * .7, 0), .01, 'steel')
        m.box((2.4, .5, .5), (.6, s * .75, -.15), bev=.08, mat='steel'); m.box((.8, .8, .02), (-2.0, s * 3.2, .12), bev=0, mat='mark')
        for y in (1.6, 2.6, 3.5):
            m.cyl(.13, 1.7, (-1.2, s * y, -.3), axis='x', seg=8, mat='cloth')
    m.cyl(.5, .1, (-5.65, 0, 0), axis='x', seg=14, mat='glow')
    return m


# ------------------------------------------------------------------ Infantry: rigid parts posed in the game
def _soldier(name, side, weapon):
    m = Model(name, side, size=512, mud=.55, camo_scale=3.2)
    red = side == 'red'
    m.to('hips', (0, 0, .95)); m.box((.24, .34, .22), (0, 0, .96), bev=.05); m.box((.27, .38, .07), (0, 0, 1.05), bev=.015, mat='dark')
    for a in (-.15, 0, .15):
        m.box((.08, .1, .14), (.15, a, .98), bev=.02, mat='cloth')
    m.to('chest', (0, 0, 1.06))
    m.box((.27, .42, .5), (0, 0, 1.32), bev=.07, taper=(1.05, 1.08)); m.box((.35, .4, .4), (.01, 0, 1.31), bev=.05, mat='cloth')
    for y in (-.13, 0, .13):
        m.box((.08, .1, .15), (.21, y, 1.22), bev=.02, mat='cloth')
    m.box((.2, .34, .42), (-.24, 0, 1.36), bev=.05, mat='net' if not red else 'dark'); m.cyl(.07, .4, (-.26, 0, 1.63), axis='y', seg=8, mat='cloth')
    m.box((.14, .06, .14), (0, .245, 1.5), bev=.01, mat='mark'); m.box((.14, .06, .14), (0, -.245, 1.5), bev=.01, mat='mark')
    m.to('head', (0, 0, 1.6)); m.ball(.105, (.015, 0, 1.7), (1, .85, 1.15), 'skin', 10, 7)
    m.ball(.155, (-.01, 0, 1.755), (1.08, .95, .82), 'paint', 12, 7); m.box((.05, .22, .05), (.13, 0, 1.76), bev=.01, mat='dark')
    if red:
        m.box((.06, .16, .1), (.1, 0, 1.68), bev=.02, mat='dark'); m.box((.1, .05, .02), (0, 0, 1.885), bev=0, mat='mark')
    else:
        m.box((.12, .06, .02), (0, 0, 1.885), bev=0, mat='mark')
    for k, s in (('L', 1), ('R', -1)):
        m.to('thigh' + k, (0, s * .1, .9)); m.cyl(.095, .44, (0, s * .1, .7), seg=8, r2=.075 + .03, bev=.02)
        m.to('shin' + k, (0, s * .1, .49)); m.cyl(.065, .42, (0, s * .1, .28), seg=8, r2=.08, bev=.015); m.box((.28, .11, .11), (.05, s * .1, .055), bev=.03, mat='dark'); m.box((.06, .13, .12), (.075, s * .1, .48), bev=.02, mat='dark')
        m.to('arm' + k, (0, s * .27, 1.5)); m.cyl(.06, .32, (0, s * .27, 1.35), seg=8, r2=.075, bev=.015)
        m.to('fore' + k, (0, s * .27, 1.2)); m.cyl(.045, .28, (0, s * .27, 1.07), seg=8, r2=.055, bev=.01); m.box((.08, .07, .1), (0, s * .27, .9), bev=.025, mat='dark')
    m.to('gun', (0, 0, 1.4))
    if weapon == 'rifle':
        m.box((.42, .05, .1), (.12, 0, 1.4), bev=.01, mat='metal'); m.box((.26, .045, .1), (-.2, 0, 1.36), bev=.01, mat='dark'); m.cyl(.016, .4, (.5, 0, 1.415), axis='x', seg=6, mat='metal')
        m.box((.06, .04, .2), (.12, 0, 1.27), (0, 12, 0), .01, 'metal'); m.box((.16, .04, .05), (.08, 0, 1.475), bev=.01, mat='metal'); m.box((.2, .055, .07), (.32, 0, 1.4), bev=.01, mat='dark')
    else:
        m.cyl(.065, 1.25, (.1, 0, 1.44), axis='x', seg=10, bev=.01, mat='paint'); m.cyl(.1, .2, (-.58, 0, 1.44), axis='x', seg=10, r2=.065, mat='metal')
        m.lathe([(0, .065), (.12, .1), (.3, .09), (.45, .01)], (.7, 0, 1.44), 'x', 10, 'mark' if red else 'cloth'); m.box((.06, .04, .16), (.12, 0, 1.31), bev=.01, mat='metal'); m.box((.14, .06, .1), (.12, .1, 1.5), bev=.01, mat='dark')
    m.points['muzzle'] = (.75, 0, 1.41)
    return m


rifle = lambda: _soldier('rifle', 'blue', 'rifle')
rocket = lambda: _soldier('rocket', 'blue', 'rocket')
conscript = lambda: _soldier('conscript', 'red', 'rifle')
breaker = lambda: _soldier('breaker', 'red', 'rocket')
# the same machine in the other side's paint: both armies field the same things
heli = lambda: vulture('heli', 'blue')
truck = lambda: hailstorm('truck', 'blue')
heavy = lambda: mammoth('heavy', 'blue')
flak = lambda: lynx('flak', 'red')

ALL = dict(warden=warden, lynx=lynx, raider=raider, jackal=jackal, boar=boar, mammoth=mammoth, hailstorm=hailstorm, vulture=vulture, wasp=wasp,
           goliath=goliath, colossus=colossus, mgnest=mgnest, atgun=atgun, howitzer=howitzer, sam=sam, rail=rail, barricade=barricade, mine=mine,
           depot=depot, command=command, falcon=falcon, rifle=rifle, rocket=rocket, conscript=conscript, breaker=breaker,
           heli=heli, truck=truck, heavy=heavy, flak=flak)
