"""Hard-surface modelling kit: builds meshes with bmesh, bakes weathered paint in Cycles, exports for the game.

Units are metres. Models face +X, Z is up. Each model is split into parts (hull, turret, gun, track...)
that share one baked texture set.
"""
import bpy, bmesh, json, math, os, struct
import numpy as np
from mathutils import Vector, Matrix, Euler
from math import radians as rad, pi, sin, cos


def lin(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c) + (1,)


PAL = {
    'blue': dict(base='#6a7050', dark='#434a36', alt='#8b8262', mark='#2f74c0', mud='#77664d', metal='#4a4b4a', cloth='#6d6a4c'),
    'red': dict(base='#5a5049', dark='#322e2c', alt='#74463a', mark='#c2281c', mud='#6d5c48', metal='#403f3f', cloth='#4c4640'),
    'none': dict(base='#74746c', dark='#55554f', alt='#8a887c', mark='#c9a227', mud='#77664d', metal='#4a4b4a', cloth='#7d7558'),
}


class Model:
    def __init__(self, name, side='blue', size=1024, camo=1.0, mud=1.0, camo_scale=.55):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.name, self.side, self.size = name, side, size
        self.pal, self.camo, self.mud, self.camo_scale = PAL[side], camo, mud, camo_scale
        self.parts, self.part, self.mats = {}, 'hull', {}
        self.pivots = {'hull': (0, 0, 0)}
        self.points = {}

    def to(self, part, pivot=None):
        self.part = part
        if pivot is not None:
            self.pivots[part] = tuple(pivot)
        self.pivots.setdefault(part, (0, 0, 0))
        return self

    # ---------- shapes ----------
    def _emit(self, bm, mat, at=(0, 0, 0), rot=(0, 0, 0), bev=0, seg=1, angle=35):
        if bev:
            bm.normal_update()
            es = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > rad(30)]
            if es:
                bmesh.ops.bevel(bm, geom=es, offset=bev, segments=seg, profile=.6, affect='EDGES', clamp_overlap=True)
        bm.transform(Matrix.Translation(at) @ Euler([rad(a) for a in rot]).to_matrix().to_4x4())
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        me = bpy.data.meshes.new(self.name)
        bm.to_mesh(me)
        bm.free()
        me.shade_smooth()
        me.set_sharp_from_angle(angle=rad(angle))
        ob = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(ob)
        me.materials.append(self.material(mat))
        self.parts.setdefault(self.part, []).append(ob)
        return ob

    def box(self, s, at=(0, 0, 0), rot=(0, 0, 0), bev=.02, mat='paint', taper=(1, 1), shift=0):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            up = v.co.z > 0
            v.co = Vector((v.co.x * s[0] * (taper[0] if up else 1) + (shift if up else 0), v.co.y * s[1] * (taper[1] if up else 1), v.co.z * s[2]))
        return self._emit(bm, mat, at, rot, bev)

    def side_profile(self, pts, w, at=(0, 0, 0), bev=.03, mat='paint', wtop=None, zsplit=None):
        """Extrude an (x, z) outline across the width. wtop narrows everything above zsplit."""
        bm = bmesh.new()
        f = bm.faces.new([bm.verts.new((x, -w / 2, z)) for x, z in pts])
        r = bmesh.ops.extrude_face_region(bm, geom=[f])
        for v in r['geom']:
            if isinstance(v, bmesh.types.BMVert):
                v.co.y = w / 2
        if wtop is not None:
            for v in bm.verts:
                if v.co.z > zsplit:
                    v.co.y *= wtop / w
        return self._emit(bm, mat, at, (0, 0, 0), bev)

    def plan(self, pts, z0, z1, at=(0, 0, 0), top=.85, shift=0, bev=.03, mat='paint', rot=(0, 0, 0), mirror=True, waist=None):
        """Extrude a top-view (x, y) outline upward; give half the outline (y>=0) when mirrored."""
        if mirror:
            pts = pts + [(x, -y) for x, y in reversed(pts) if y > 1e-6]
        bm = bmesh.new()
        rings = [(z0, 1, 0)] if waist is None else [(z0, waist[1], 0), (waist[0], 1, 0)]
        rings.append((z1, top, shift))
        loops = [[bm.verts.new((x * k + s, y * k, z)) for x, y in pts] for z, k, s in rings]
        n = len(pts)
        for a, b in zip(loops, loops[1:]):
            for i in range(n):
                bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
        bm.faces.new(loops[0][::-1])
        bm.faces.new(loops[-1])
        return self._emit(bm, mat, at, rot, bev)

    def cyl(self, r, h, at=(0, 0, 0), axis='z', seg=16, r2=None, bev=0, mat='paint', rot=None):
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h)
        ro = rot or {'z': (0, 0, 0), 'x': (0, 90, 0), 'y': (90, 0, 0)}[axis]
        return self._emit(bm, mat, at, ro, bev, angle=40)

    def lathe(self, prof, at=(0, 0, 0), axis='x', seg=16, mat='metal', rot=None):
        """prof: list of (distance along axis, radius)."""
        bm = bmesh.new()
        rings = [[bm.verts.new((r * cos(2 * pi * i / seg), r * sin(2 * pi * i / seg), d)) for i in range(seg)] for d, r in prof]
        for a, b in zip(rings, rings[1:]):
            for i in range(seg):
                bm.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])
        ro = rot or {'z': (0, 0, 0), 'x': (0, 90, 0), 'y': (90, 0, 0)}[axis]
        return self._emit(bm, mat, at, ro, 0, angle=40)

    def ball(self, r, at=(0, 0, 0), scale=(1, 1, 1), mat='paint', u=12, v=8, rot=(0, 0, 0)):
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=r)
        for w in bm.verts:
            w.co = Vector((w.co.x * scale[0], w.co.y * scale[1], w.co.z * scale[2]))
        return self._emit(bm, mat, at, rot, 0, angle=60)

    def bag(self, at, yaw=0, s=(.62, .34, .2), mat='sandbag', tilt=0):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=1, use_grid_fill=True)
        rng = np.random.default_rng(abs(hash((round(at[0], 2), round(at[1], 2), round(at[2], 2)))) % 2 ** 32)
        for v in bm.verts:
            n = v.co.normalized() * .6
            p = v.co.lerp(n, .5)
            v.co = Vector((p.x * s[0], p.y * s[1], p.z * s[2])) * float(1 + rng.normal(0, .025))
        return self._emit(bm, mat, at, (tilt, 0, yaw), 0, angle=80)

    def sandbag_ring(self, r, rows=3, arc=(0, 360), at=(0, 0, 0), sy=1.0, mat='sandbag', len_=.62, h=.17):
        for row in range(rows):
            rr = r + (rows - row) * .05
            n = max(3, int(abs(rad(arc[1] - arc[0])) * rr / (len_ * .92)))
            full = abs(arc[1] - arc[0]) >= 359
            for i in range(n if full else n + 1):
                a = arc[0] + (arc[1] - arc[0]) * (i + (.5 if row % 2 else 0)) / n
                if not full and a > max(arc) + 1:
                    continue
                x, y = cos(rad(a)) * rr, sin(rad(a)) * rr * sy
                self.bag((at[0] + x, at[1] + y, at[2] + .1 + row * h), a + 90, mat=mat, s=(len_, .36, .21))

    # ---------- fittings ----------
    def hatch(self, at, r=.32, mat='paint'):
        x, y, z = at
        self.cyl(r * 1.18, .07, (x, y, z + .03), seg=18, bev=.015, mat=mat)
        self.cyl(r, .06, (x, y, z + .09), seg=18, bev=.02, mat=mat)
        self.box((r * .7, .05, .05), (x, y, z + .15), bev=.01, mat='metal')

    def cupola(self, at, r=.42):
        x, y, z = at
        self.cyl(r, .22, (x, y, z + .1), seg=18, bev=.03)
        for i in range(7):
            a = rad(-90 + i * 30)
            self.box((.1, .16, .09), (x + cos(a) * r * .95, y + sin(a) * r * .95, z + .17), (0, 0, math.degrees(a)), .01, 'glass')
        self.hatch((x, y, z + .2), r * .72)

    def grille(self, s, at, n=7, axis='x'):
        self.box((s[0], s[1], .05), at, bev=.01, mat='dark')
        for i in range(n):
            t = (i + .5) / n - .5
            if axis == 'x':
                self.box((s[0] / n * .5, s[1] * .96, .05), (at[0] + t * s[0], at[1], at[2] + .035), (0, 25, 0), 0, 'metal')
            else:
                self.box((s[0] * .96, s[1] / n * .5, .05), (at[0], at[1] + t * s[1], at[2] + .035), (25, 0, 0), 0, 'metal')

    def mg(self, at, yaw=0, L=1.3, shield=False):
        """Roof machine gun; yaw in degrees."""
        c, s = cos(rad(yaw)), sin(rad(yaw))
        P = lambda d, o=0, z=0: (at[0] + c * d - s * o, at[1] + s * d + c * o, at[2] + z)
        self.cyl(.05, .28, P(0, 0, .1), seg=8, mat='metal')
        self.box((.62, .12, .16), P(.05, 0, .3), (0, 0, yaw), .015, 'metal')
        self.cyl(.032, L, P(.35 + L / 2, 0, .32), mat='metal', seg=8, rot=(0, 90, yaw))
        self.cyl(.05, .18, P(.35 + L, 0, .32), mat='metal', seg=8, rot=(0, 90, yaw))
        self.box((.3, .16, .2), P(.02, .17, .27), (0, 0, yaw), .015, 'cloth')
        if shield:
            self.box((.05, .8, .55), P(.4, 0, .34), (0, -8, yaw), .01)

    def smoke_pots(self, at, side=1, n=4):
        for i in range(n):
            a = 20 + i * 14
            self.cyl(.055, .26, (at[0] - i * .13, at[1] + side * i * .02, at[2] + (i % 2) * .1), seg=8, mat='metal', rot=(0, 62, side * a))

    def antenna(self, at, h=1.9, lean=6):
        self.cyl(.05, .12, (at[0], at[1], at[2] + .05), seg=8, mat='metal')
        self.cyl(.022, h, (at[0] - sin(rad(lean)) * h / 2, at[1], at[2] + h / 2), seg=5, r2=.01, mat='dark', rot=(0, -lean, 0))

    def roll(self, at, L=1.1, r=.16, axis='y', mat='cloth'):
        self.cyl(r, L, at, axis=axis, seg=12, bev=.03, mat=mat)
        for t in (-.28, .28):
            p = [at[0], at[1], at[2]]
            p[{'x': 0, 'y': 1}[axis]] += t * L
            self.cyl(r * 1.05, .05, p, axis=axis, seg=12, mat='dark')

    def jerry(self, at, yaw=0):
        self.box((.17, .34, .44), at, (0, 0, yaw), .035, 'cloth')
        self.box((.05, .2, .05), (at[0], at[1], at[2] + .24), (0, 0, yaw), .01, 'metal')

    def cable(self, pts, r=.028, mat='metal'):
        for a, b in zip(pts, pts[1:]):
            a, b = Vector(a), Vector(b)
            d = b - a
            q = d.to_track_quat('Z', 'Y').to_euler()
            self.cyl(r, d.length * 1.04, (a + b) / 2, seg=6, mat=mat, rot=[math.degrees(t) for t in q])

    def lamp(self, at, r=.1, mat='lamp'):
        self.cyl(r, .1, at, axis='x', seg=10, bev=.01, mat='metal')
        self.cyl(r * .8, .03, (at[0] + .055, at[1], at[2]), axis='x', seg=10, mat=mat)

    def barrel(self, at, L, r, brake=True, sleeve=True, evac=.55, mat='paint'):
        """Main gun along +X starting at `at`."""
        p = [(0, r * 1.75), (.35, r * 1.7), (.38, r * 1.25)]
        if sleeve:
            for i in range(3):
                d = .5 + i * (L * evac - .5) / 3
                p += [(d, r * 1.22), (d + .04, r * 1.3), (d + .1, r * 1.3), (d + .14, r * 1.18)]
        if evac:
            p += [(L * evac, r * 1.15), (L * evac + .08, r * 1.65), (L * evac + .75, r * 1.65), (L * evac + .85, r * 1.1)]
        p += [(L - (.5 if brake else .12), r)]
        if brake:
            p += [(L - .48, r * 1.7), (L - .3, r * 1.75), (L - .28, r * 1.15), (L - .2, r * 1.15), (L - .18, r * 1.7), (L, r * 1.6)]
        else:
            p += [(L - .1, r * 1.25), (L, r * 1.25)]
        self.lathe(p, at, 'x', 14, mat)
        self.cyl(r * .72, .02, (at[0] + L + .001, at[1], at[2]), axis='x', seg=12, mat='black')

    def wheels(self, n, r, x0, x1, y, w=.42, z=None, mat='rubber', sprocket=True):
        z = r + .08 if z is None else z
        for sgn in (1, -1):
            for i in range(n):
                x = x0 + (x1 - x0) * i / (n - 1)
                self.cyl(r, w, (x, sgn * y, z), axis='y', seg=16, bev=.03, mat=mat)
                self.cyl(r * .68, .04, (x, sgn * (y + w / 2 + .01), z), axis='y', seg=14, bev=.01)
                self.cyl(r * .24, .09, (x, sgn * (y + w / 2 + .03), z), axis='y', seg=10, bev=.01, mat='metal')

    def track(self, x0, x1, y, w, r, top, front=.55, rear=.5, part='track', pitch=.5):
        """A closed track band on both sides. UV runs along the loop so the game can scroll it."""
        pts = []
        def arc(cx, cz, rr, a0, a1, n):
            for i in range(n + 1):
                a = rad(a0 + (a1 - a0) * i / n)
                pts.append((cx + cos(a) * rr, cz + sin(a) * rr))
        arc(x1 + front, top - r * .62, r * .62, 75, -48, 6)      # front idler, raised
        arc(x1, r, r, -62, -90, 2)
        arc(x0, r, r, -90, -118, 2)
        arc(x0 - rear, top - r * .62, r * .62, 228, 105, 6)      # rear sprocket, raised
        for i in range(1, 6):
            t = i / 6
            pts.append((x0 - rear + (x1 + front - x0 + rear) * t, top - .05 * sin(pi * t) ** .6))
        keep = self.part
        self.to(part)
        bm = bmesh.new()
        uv = bm.loops.layers.uv.new('UVMap')
        n = len(pts)
        cum = [0]
        for i in range(n):
            a, b = pts[i], pts[(i + 1) % n]
            cum.append(cum[-1] + math.dist(a, b))
        total = round(cum[-1] / pitch)
        cx, cz = sum(p[0] for p in pts) / n, sum(p[1] for p in pts) / n
        for sgn in (1, -1):
            o, inn = [], []
            for i, (px, pz) in enumerate(pts):
                a, b = pts[i - 1], pts[(i + 1) % n]
                tx, tz = b[0] - a[0], b[1] - a[1]
                l = math.hypot(tx, tz) or 1
                nx, nz = tz / l, -tx / l
                if nx * (px - cx) + nz * (pz - cz) < 0:
                    nx, nz = -nx, -nz
                o.append([bm.verts.new((px, sgn * y + s * w / 2, pz)) for s in (-1, 1)])
                inn.append([bm.verts.new((px - nx * .09, sgn * y + s * w / 2, pz - nz * .09)) for s in (-1, 1)])
            for i in range(n):
                j = (i + 1) % n
                u0, u1 = cum[i] / cum[-1] * total, cum[i + 1] / cum[-1] * total
                for vs, vv in (((o[i][0], o[i][1], o[j][1], o[j][0]), (.0, .8, .8, .0)),
                               ((o[i][1], inn[i][1], inn[j][1], o[j][1]), (.8, 1, 1, .8)),
                               ((inn[i][0], o[i][0], o[j][0], inn[j][0]), (1, .8, .8, 1))):
                    f = bm.faces.new(vs)
                    for lp, v in zip(f.loops, vv):
                        pass
                    us = (u0, u0, u1, u1)
                    for lp, u, v in zip(f.loops, us, vv):
                        lp[uv].uv = (u, v)
        self._emit(bm, 'trackmat', angle=50)
        self.to(keep)

    # ---------- materials ----------
    def material(self, key):
        if key in self.mats:
            return self.mats[key]
        m = bpy.data.materials.new(key)
        m.use_nodes = True
        nt = m.node_tree
        N, L = nt.nodes, nt.links
        N.clear()
        out = N.new('ShaderNodeOutputMaterial')
        bsdf = N.new('ShaderNodeBsdfPrincipled')
        em = N.new('ShaderNodeEmission')
        geo, tc = N.new('ShaderNodeNewGeometry'), N.new('ShaderNodeTexCoord')
        P = self.pal

        def math_(op, a, b=None, c=None, clamp=False):
            n = N.new('ShaderNodeMath')
            n.operation, n.use_clamp = op, clamp
            for i, v in enumerate((a, b, c)):
                if v is None:
                    continue
                if isinstance(v, (int, float)):
                    n.inputs[i].default_value = v
                else:
                    L.new(v, n.inputs[i])
            return n.outputs[0]

        def noise(scale, detail=5, rough=.6, off=0.0):
            mp = N.new('ShaderNodeMapping')
            mp.inputs['Location'].default_value = (off, off * 1.7, off * .3)
            L.new(tc.outputs['Object'], mp.inputs[0])
            n = N.new('ShaderNodeTexNoise')
            n.inputs['Scale'].default_value, n.inputs['Detail'].default_value, n.inputs['Roughness'].default_value = scale, detail, rough
            L.new(mp.outputs[0], n.inputs['Vector'])
            return n.outputs[0]

        def ramp(v, lo, hi):
            n = N.new('ShaderNodeMapRange')
            n.interpolation_type = 'SMOOTHSTEP'
            L.new(v, n.inputs[0])
            n.inputs[1].default_value, n.inputs[2].default_value = lo, hi
            return n.outputs[0]

        def mix(f, a, b):
            n = N.new('ShaderNodeMix')
            n.data_type = 'RGBA'
            if isinstance(f, (int, float)):
                n.inputs[0].default_value = f
            else:
                L.new(f, n.inputs[0])
            for i, v in ((6, a), (7, b)):
                if isinstance(v, tuple):
                    n.inputs[i].default_value = v
                else:
                    L.new(v, n.inputs[i])
            return n.outputs[2]

        def scale(c, f):
            return mix(math_('SUBTRACT', 1, f, clamp=True), c, (0, 0, 0, 1))

        base = {
            'paint': P['base'], 'mark': P['mark'], 'metal': P['metal'], 'dark': '#2b2b2a', 'black': '#080808', 'rubber': '#2a2826',
            'glass': '#1a2b33', 'cloth': P['cloth'], 'sandbag': '#9c8a67', 'concrete': '#96938b', 'wood': '#7a5f40', 'lamp': '#fff1c4',
            'white': '#cfcabb', 'trackmat': '#4b4744', 'skin': '#a67857', 'net': '#565c40', 'earth': '#65523c', 'yellow': '#c89b2b',
            'glow': '#ff8a3a', 'steel': '#7d7f80', 'coil': '#a8713a', 'screen': '#7fd0ff', 'brick': '#8a5a45', 'roof': '#6d4538',
        }[key]
        rough0 = dict(paint=.72, mark=.62, metal=.48, glass=.12, rubber=.9, lamp=.3, white=.7, steel=.38, coil=.35).get(key, .92)
        metal0 = dict(metal=.75, steel=.9, coil=.9, trackmat=.6).get(key, 0)
        col = lin(base)
        fine = noise(9, 6, .65, 3)
        grime = noise(2.2, 6, .62, 7)
        if key == 'paint' and self.camo:
            a = ramp(noise(self.camo_scale, 2, .5, 1), .505, .525)
            b = ramp(noise(self.camo_scale * 1.15, 2, .5, 21), .56, .58)
            col = mix(math_('MULTIPLY', a, self.camo), col, lin(P['dark']))
            col = mix(math_('MULTIPLY', b, self.camo), col, lin(P['alt']))
        if key == 'sandbag':
            col = mix(ramp(noise(.9, 2, .5, 5), .3, .7), lin('#a8966f'), lin('#7f7053'))
        if key == 'brick':
            bt = N.new('ShaderNodeTexBrick')
            mpb = N.new('ShaderNodeMapping')
            mpb.inputs['Rotation'].default_value = (rad(90), 0, 0)
            sx = N.new('ShaderNodeSeparateXYZ'); L.new(tc.outputs['Object'], sx.inputs[0])
            cx = N.new('ShaderNodeCombineXYZ'); L.new(math_('ADD', sx.outputs[0], sx.outputs[1]), cx.inputs[0]); L.new(sx.outputs[2], cx.inputs[1])
            L.new(cx.outputs[0], bt.inputs['Vector'])
            bt.inputs['Scale'].default_value = 2.2
            bt.inputs['Color1'].default_value, bt.inputs['Color2'].default_value, bt.inputs['Mortar'].default_value = lin('#8f5b45'), lin('#6f4637'), lin('#a09482')
            col = bt.outputs[0]
        # tonal variation
        vari = math_('ADD', .72, math_('MULTIPLY', fine, .55))
        if key not in ('black', 'lamp', 'glow', 'screen'):
            col = scale(col, math_('MINIMUM', vari, 1.0)) if not isinstance(col, tuple) else scale(mix(0, col, col), math_('MINIMUM', vari, 1.0))
        rough = math_('ADD', rough0 - .1, math_('MULTIPLY', grime, .2), clamp=True)
        metal = metal0
        # rounded-edge normal, also used to find worn edges
        bev = N.new('ShaderNodeBevel')
        bev.samples = 6
        bev.inputs[0].default_value = .035
        if key in ('paint', 'mark', 'metal', 'steel', 'white', 'yellow', 'concrete', 'brick'):
            dot = N.new('ShaderNodeVectorMath')
            dot.operation = 'DOT_PRODUCT'
            L.new(bev.outputs[0], dot.inputs[0])
            L.new(geo.outputs['Normal'], dot.inputs[1])
            edge = math_('MULTIPLY', ramp(math_('SUBTRACT', 1, dot.outputs['Value']), .015, .11), ramp(noise(6, 5, .7, 11), .44, .62))
            col = mix(math_('MULTIPLY', edge, .75), col, lin('#a9a797' if key != 'concrete' else '#c0bdb3'))
            # scattered chips
            chip = math_('MULTIPLY', ramp(noise(14, 3, .6, 15), .66, .7), .55 if key in ('paint', 'mark', 'yellow') else 0)
            col = mix(chip, col, lin('#3c3029'))
            # rain streaks and rust weep
            streak = N.new('ShaderNodeTexNoise')
            mp = N.new('ShaderNodeMapping')
            mp.inputs['Scale'].default_value = (7, 7, .8)
            L.new(tc.outputs['Object'], mp.inputs[0])
            L.new(mp.outputs[0], streak.inputs['Vector'])
            col = mix(math_('MULTIPLY', ramp(streak.outputs[0], .54, .74), .4), col, lin('#3a3028'))
        ao = N.new('ShaderNodeAmbientOcclusion')
        ao.samples = 12
        ao.inputs['Distance'].default_value = .9
        aov = ao.outputs['AO']
        if key not in ('lamp', 'glow', 'screen', 'black'):
            sep = N.new('ShaderNodeSeparateXYZ')
            L.new(tc.outputs['Object'], sep.inputs[0])
            sn = N.new('ShaderNodeSeparateXYZ')
            L.new(geo.outputs['Normal'], sn.inputs[0])
            if self.mud:
                # mud thrown up from the ground, dust settled in corners and on top
                low = math_('SUBTRACT', 1, ramp(math_('ADD', sep.outputs[2], math_('MULTIPLY', math_('SUBTRACT', grime, .5), 1.5)), .15, 1.25))
                col = mix(math_('MULTIPLY', low, .85 * self.mud), col, lin(P['mud']))
                dust = math_('MULTIPLY', ramp(sn.outputs[2], .5, 1), ramp(grime, .42, .68))
                col = mix(math_('MULTIPLY', dust, .3 * self.mud), col, lin('#94866c'))
                rough = math_('MAXIMUM', rough, math_('MULTIPLY', low, .95))
            cav = ramp(aov, .1, .85)
            col = mix(math_('MULTIPLY', math_('SUBTRACT', 1, cav), .4), col, lin('#2a231b'))
            col = scale(col, math_('ADD', .34, math_('MULTIPLY', math_('POWER', aov, 1.15), .66)))
        L.new(bev.outputs[0], bsdf.inputs['Normal'])
        L.new(bsdf.outputs[0], out.inputs[0])
        orm = N.new('ShaderNodeCombineColor')
        L.new(aov, orm.inputs[0])
        L.new(rough, orm.inputs[1])
        orm.inputs[2].default_value = metal
        m['src'] = 1
        self._ports = getattr(self, '_ports', {})
        self._ports[key] = (nt, em, out, bsdf, col, orm.outputs[0])
        self.mats[key] = m
        return m

    # ---------- finish ----------
    def join(self):
        obs = {}
        for p, lst in self.parts.items():
            for o in bpy.context.selected_objects:
                o.select_set(False)
            for o in lst:
                o.select_set(True)
            bpy.context.view_layer.objects.active = lst[0]
            if len(lst) > 1:
                bpy.ops.object.join()
            o = bpy.context.view_layer.objects.active
            o.name = p
            obs[p] = o
        self.obs = obs
        return obs

    def unwrap(self):
        obs = [o for p, o in self.obs.items() if p != 'track']
        for o in bpy.context.selected_objects:
            o.select_set(False)
        for o in obs:
            o.select_set(True)
            if not o.data.uv_layers:
                o.data.uv_layers.new(name='UVMap')
        bpy.context.view_layer.objects.active = obs[0]
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=rad(60), island_margin=.0025, area_weight=0, correct_aspect=True, scale_to_bounds=False)
        bpy.ops.object.mode_set(mode='OBJECT')

    def bake(self, out, samples=10, threads=1):
        sc = bpy.context.scene
        sc.render.engine = 'CYCLES'
        sc.cycles.device = 'CPU'
        sc.cycles.samples = samples
        sc.render.threads_mode, sc.render.threads = 'FIXED', threads
        sc.view_settings.view_transform = 'Raw' if 'Raw' in [i.identifier for i in sc.view_settings.bl_rna.properties['view_transform'].enum_items] else 'Standard'
        sc.render.bake.margin = 6
        obs = [o for p, o in self.obs.items() if p != 'track']
        os.makedirs(out, exist_ok=True)
        ground = None
        if self.mud:
            bm = bmesh.new()
            bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=30)
            me = bpy.data.meshes.new('g')
            bm.to_mesh(me)
            ground = bpy.data.objects.new('g', me)
            ground.location.z = -.02
            sc.collection.objects.link(ground)
        for kind in ('color', 'orm', 'normal'):
            img = bpy.data.images.new(kind, self.size, self.size, alpha=False, float_buffer=False)
            img.colorspace_settings.name = 'sRGB' if kind == 'color' else 'Non-Color'
            for key, (nt, em, mo, bsdf, col, orm) in self._ports.items():
                t = nt.nodes.get('bake') or nt.nodes.new('ShaderNodeTexImage')
                t.name = 'bake'
                t.image = img
                nt.nodes.active = t
                if kind == 'normal':
                    nt.links.new(bsdf.outputs[0], mo.inputs[0])
                else:
                    src = col if kind == 'color' else orm
                    if isinstance(src, tuple):
                        em.inputs[0].default_value = src
                    else:
                        nt.links.new(src, em.inputs[0])
                    nt.links.new(em.outputs[0], mo.inputs[0])
            for o in bpy.context.selected_objects:
                o.select_set(False)
            for o in obs:
                o.select_set(True)
            bpy.context.view_layer.objects.active = obs[0]
            for i, o in enumerate(obs):
                for x in obs:
                    x.select_set(x is o)
                bpy.context.view_layer.objects.active = o
                sc.render.bake.use_clear = i == 0
                bpy.ops.object.bake(type='NORMAL' if kind == 'normal' else 'EMIT', use_clear=i == 0, margin=6)
            img.filepath_raw = f'{out}/{self.name}_{kind}.png'
            img.file_format = 'PNG'
            img.save()
        if ground:
            bpy.data.objects.remove(ground)

    def geometry(self):
        """Triangulated, de-duplicated vertex data per part, in game axes (x forward, y up, z right)."""
        res = {}
        for p, o in self.obs.items():
            me = o.data
            me.calc_loop_triangles()
            nl = len(me.loops)
            co = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
            vi = np.empty(nl, 'i4'); me.loops.foreach_get('vertex_index', vi)
            no = np.empty(nl * 3, 'f4'); me.corner_normals.foreach_get('vector', no); no = no.reshape(-1, 3)
            uv = np.empty(nl * 2, 'f4'); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
            tr = np.empty(len(me.loop_triangles) * 3, 'i4'); me.loop_triangles.foreach_get('loops', tr)
            pv = np.array(self.pivots.get(p, (0, 0, 0)), 'f4')
            v = np.concatenate([co[vi] - pv, no, uv], 1)[tr]
            v = np.round(v, 4)
            u, inv = np.unique(v, axis=0, return_inverse=True)
            g = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
            res[p] = dict(pos=g(u[:, :3]), nor=g(u[:, 3:6]), uv=u[:, 6:8], idx=inv.reshape(-1).astype('u4'),
                          pivot=[float(pv[0]), float(pv[2]), float(-pv[1])])
        return res

    def export(self, out):
        geo = self.geometry()
        blob, meta = b'', {}
        for p, g in geo.items():
            lo, hi = g['pos'].min(0), g['pos'].max(0)
            ext = np.maximum(hi - lo, 1e-5)
            n = len(g['pos'])
            q = np.zeros((n, 4), 'u2')
            q[:, :3] = np.round((g['pos'] - lo) / ext * 65535)
            nn = np.zeros((n, 4), 'i1')
            nn[:, :3] = np.round(np.clip(g['nor'], -1, 1) * 127)
            uvf = g['uv'].astype('f4')
            idx = g['idx'].astype('u2') if n < 65536 else g['idx']
            chunk = q.tobytes() + nn.tobytes() + uvf.tobytes() + idx.tobytes()
            chunk += b'\0' * (-len(chunk) % 4)
            meta[p] = dict(at=len(blob), n=n, i=len(idx), wide=n >= 65536, lo=[round(float(x), 5) for x in lo], ext=[round(float(x), 5) for x in ext],
                           pivot=[round(x, 4) for x in g['pivot']])
            blob += chunk
        os.makedirs(out, exist_ok=True)
        open(f'{out}/{self.name}.bin', 'wb').write(blob)
        pts = {k: [round(v[0], 3), round(v[2], 3), round(-v[1], 3)] for k, v in self.points.items()}
        json.dump(dict(parts=meta, points=pts, tris=sum(m['i'] // 3 for m in meta.values())), open(f'{out}/{self.name}.json', 'w'))

    def dress(self, out):
        """Swap the bake materials for one plain PBR material using the baked textures (for icon renders)."""
        m = bpy.data.materials.new('final')
        m.use_nodes = True
        nt = m.node_tree
        b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
        def tex(k):
            t = nt.nodes.new('ShaderNodeTexImage')
            t.image = bpy.data.images.load(f'{out}/{self.name}_{k}.png', check_existing=False)
            if k != 'color':
                t.image.colorspace_settings.name = 'Non-Color'
            return t.outputs[0]
        nt.links.new(tex('color'), b.inputs['Base Color'])
        s = nt.nodes.new('ShaderNodeSeparateColor')
        nt.links.new(tex('orm'), s.inputs[0])
        nt.links.new(s.outputs[1], b.inputs['Roughness'])
        nt.links.new(s.outputs[2], b.inputs['Metallic'])
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nt.links.new(tex('normal'), nm.inputs[1])
        nt.links.new(nm.outputs[0], b.inputs['Normal'])
        tr = bpy.data.materials.new('tr')
        tr.use_nodes = True
        tb = next(n for n in tr.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        tb.inputs['Base Color'].default_value = lin('#4b4138')
        tb.inputs['Roughness'].default_value = .8
        for p, o in self.obs.items():
            o.data.materials.clear()
            o.data.materials.append(tr if p == 'track' else m)

    def icon(self, path, hdri, res=(320, 224), yaw=-38, pitch=26, spp=40, threads=1, zoom=1.0, lens=70):
        sc = bpy.context.scene
        w = bpy.data.worlds.new('w')
        sc.world = w
        w.use_nodes = True
        bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND')
        env = w.node_tree.nodes.new('ShaderNodeTexEnvironment')
        env.image = bpy.data.images.load(hdri)
        w.node_tree.links.new(env.outputs[0], bg.inputs[0])
        bg.inputs[1].default_value = .75
        sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
        sun.data.energy, sun.data.angle = 4.2, .03
        sun.data.color = (1, .93, .82)
        sun.rotation_euler = (rad(48), rad(8), rad(-25))
        sc.collection.objects.link(sun)
        pts = [o.matrix_world @ Vector(c) for o in self.obs.values() for c in o.bound_box]
        lo = Vector([min(p[i] for p in pts) for i in range(3)])
        hi = Vector([max(p[i] for p in pts) for i in range(3)])
        ctr = (lo + hi) / 2
        cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
        cam.data.lens = lens
        d = Vector((cos(rad(yaw)) * cos(rad(pitch)), sin(rad(yaw)) * cos(rad(pitch)), sin(rad(pitch))))
        cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
        sc.collection.objects.link(cam)
        sc.camera = cam
        sc.render.resolution_x, sc.render.resolution_y = res
        bpy.context.view_layer.update()
        # fit the bounding box to the frame
        inv = cam.rotation_euler.to_matrix().transposed()
        ax = math.tan(cam.data.angle_x / 2)
        ay = ax * res[1] / res[0]
        dist = 0
        for p in pts:
            q = inv @ (p - ctr)
            dist = max(dist, abs(q.x) / ax + q.z, abs(q.y) / ay + q.z)
        cam.location = ctr + d * dist * 1.05 / zoom
        sc.render.film_transparent = True
        sc.cycles.samples = spp
        sc.cycles.use_denoising = True
        sc.render.threads_mode, sc.render.threads = 'FIXED', threads
        sc.view_settings.view_transform = 'AgX'
        sc.view_settings.look = 'AgX - Medium High Contrast'
        sc.view_settings.exposure = .25
        sc.render.image_settings.file_format = 'PNG'
        sc.render.image_settings.color_mode = 'RGBA'
        sc.render.filepath = path
        bpy.ops.render.render(write_still=True)
