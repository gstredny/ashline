"""python props.py <src models> <out> <hdri> name...   Scanned props (decimated), ruined buildings and tree billboards."""
import sys, os, glob, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from army import *
src, out, hdri, names = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4:]
os.makedirs(out, exist_ok=True)
SUN = Vector((-.55, .35, .75)).normalized()        # same sun as the game, in Blender axes
PITCH = 50


def load(a):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=glob.glob(f'{src}/{a}/*.gltf')[0])
    return [o for o in bpy.context.scene.objects if o.type == 'MESH']


SCAN = {  # name: (asset, target tris, object index or None for all, target size in metres of the longest side)
    'rocka': ('namaqualand_boulder_02', 420, None, 3.4), 'rockb': ('namaqualand_boulder_05', 420, None, 3.0),
    'rockc': ('rock_07', 260, None, 1.6), 'barrel': ('Barrel_01', 260, None, .95), 'crate': ('old_military_crate', 200, None, 1.3), 'jersey': ('concrete_road_barrier', 220, None, 2.6),
    'tyre': ('old_tyre', 260, None, .95), 'log': ('dead_tree_trunk', 420, None, 4.5),
}


def scan(n):
    a, tris, idx, size = SCAN[n]
    obs = load(a)
    obs = [obs[idx]] if idx is not None else obs
    for o in list(bpy.context.scene.objects):
        if o.type == 'MESH' and o not in obs:
            bpy.data.objects.remove(o)
    for o in obs:
        o.select_set(True)
        o.data = o.data.copy()
    bpy.context.view_layer.objects.active = obs[0]
    if len(obs) > 1:
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    m = o.modifiers.new('d', 'DECIMATE')
    m.ratio = min(1, tris / max(1, sum(len(p.vertices) - 2 for p in o.data.polygons)))
    bpy.ops.object.modifier_apply(modifier='d')
    co = np.array([v.co[:] for v in o.data.vertices])
    lo, hi = co.min(0), co.max(0)
    k = size / max(hi - lo)
    for v in o.data.vertices:
        v.co = Vector(((v.co.x - (lo[0] + hi[0]) / 2) * k, (v.co.y - (lo[1] + hi[1]) / 2) * k, (v.co.z - lo[2]) * k))
    M = Model.__new__(Model)
    M.name, M.obs, M.pivots, M.points = n, {'hull': o}, {}, {}
    M.export(out)
    # textures: find the base colour and normal images
    mat = o.data.materials[0]
    for img in {x.image for x in mat.node_tree.nodes if x.type == 'TEX_IMAGE' and x.image}:
        f = bpy.path.abspath(img.filepath)
        k2 = 'color' if 'diff' in f or 'col' in f.lower().split('/')[-1] else 'normal' if 'nor' in f.split('/')[-1] else 'orm' if 'arm' in f or 'rough' in f else None
        if k2:
            import shutil
            shutil.copy(f, f'{out}/{n}_{k2}' + os.path.splitext(f)[1])
    print('PROP', n, len(o.data.loop_triangles) or len(o.data.polygons), flush=True)


def building(name, w, d, floors, ruin, seed, brick):
    """A bombed-out building: panels, window holes, broken floors and rubble."""
    m = Model(name, 'none', size=1024, camo=0, mud=.9)
    r = random.Random(seed)
    fh, t = 2.9, .28
    mat = 'brick' if brick else 'concrete'
    def top(x, y):                              # how much of the wall is left here
        n = .5 + .5 * sin(x * .55 + seed) * cos(y * .6 + seed * 1.7) + r.uniform(-.12, .12)
        return floors * fh * max(.16, min(1, 1.15 - ruin * n * 1.25))
    def wall(x0, y0, x1, y1):
        L = math.hypot(x1 - x0, y1 - y0); n = max(1, round(L / 2.1)); a = math.degrees(math.atan2(y1 - y0, x1 - x0)); s = L / n
        for i in range(n):
            cx, cy = x0 + (x1 - x0) * (i + .5) / n, y0 + (y1 - y0) * (i + .5) / n
            hh = top(cx, cy)
            for f in range(floors):
                z = f * fh
                if hh < z + .5:
                    break
                full = min(fh, hh - z)
                P = lambda o: (cx + cos(rad(a)) * o, cy + sin(rad(a)) * o)
                if full < fh * .9:
                    k = full * r.uniform(.6, 1)
                    m.box((s * .52, t, full), (*P(-s * .24), z + full / 2), (0, 0, a), .02, mat); m.box((s * .5, t, k), (*P(s * .25), z + k / 2), (0, 0, a), .02, mat)
                else:
                    m.box((s, t, .95), (*P(0), z + .47), (0, 0, a), .015, mat); m.box((s, t, .55), (*P(0), z + fh - .27), (0, 0, a), .015, mat)
                    for q in (-1, 1):
                        m.box((s * .24, t, 1.45), (*P(q * s * .38), z + 1.65), (0, 0, a), .015, mat)
                    m.box((s * .56, t * 1.5, .1), (*P(0), z + .98), (0, 0, a), .015, 'concrete')
                    if r.random() < .3:
                        m.box((s * .5, .05, 1.4), (*P(0), z + 1.65), (0, 0, a), 0, 'wood')
    X, Y = w / 2 - .3, d / 2 - .3
    wall(-X, -Y, X, -Y); wall(X, -Y, X, Y); wall(X, Y, -X, Y); wall(-X, Y, -X, -Y)
    if w > 12:
        for i in range(1, int(w // 8)):
            x = -X + i * 2 * X / int(w // 8); wall(x, -Y, x, Y)
    for f in range(floors + 1):                  # floors and roof, partly fallen in
        nx, ny = max(2, round(w / 2.4)), max(2, round(d / 2.4))
        for i in range(nx):
            for j in range(ny):
                x, y = -X + (i + .5) * 2 * X / nx, -Y + (j + .5) * 2 * Y / ny
                if f and top(x, y) < f * fh - .2 or (f and r.random() < ruin * .35):
                    continue
                m.box((2 * X / nx, 2 * Y / ny, .2), (x, y, f * fh + .02 if f else .06), (r.uniform(-1, 1) * f, r.uniform(-1, 1) * f, 0), .01, 'concrete' if f != floors or not brick else 'roof')
    for i in range(int(w * d * .32 * ruin) + 8):
        s = r.uniform(.25, 1.1); e = r.random() < .45
        x, y = (r.uniform(-X - .6, X + .6), r.choice((-1, 1)) * (Y + r.uniform(-.8, .7))) if e else (r.uniform(-X, X), r.uniform(-Y, Y))
        m.box((s, s * r.uniform(.5, 1), s * r.uniform(.25, .6)), (x, y, .15 + r.uniform(0, .35)), (r.uniform(-25, 25), r.uniform(-25, 25), r.uniform(0, 180)), .02, r.choice((mat, mat, 'concrete', 'wood')))
    for i in range(6):
        m.cable([(r.uniform(-X, X), r.uniform(-Y, Y), .2), (r.uniform(-X, X), r.uniform(-Y, Y), r.uniform(.6, 2.2))], .05, 'metal')
    m.join(); m.unwrap(); m.bake(out, 6); m.export(out)
    print('BUILDING', name, flush=True)


BUILD = {'house': (9, 7, 2, .75, 3, True), 'housb': (8, 6, 2, .95, 8, True), 'block': (24, 12, 3, .8, 5, False), 'works': (16, 9, 2, .7, 11, False), 'shed': (26, 6, 1, .55, 14, True)}

TREES = {  # name: (asset, object index or None, height m, mode)
    'fir': ('fir_tree_01', None, 9.5, ''), 'firsnow': ('fir_tree_01', None, 9.5, 'snow'), 'leaf': ('island_tree_02', None, 7.5, ''), 'quiver': ('quiver_tree_01', None, 5.5, ''),
    'shrub': ('searsia_burchellii', None, 2.4, ''), 'shrubb': ('wild_rooibos_bush', None, 1.5, ''), 'tuft': ('grass_medium_01', None, .9, ''), 'dead': ('fir_tree_01', None, 8.5, 'burnt'),
}


def tree(n, views=4, px=256):
    a, idx, height, mode = TREES[n]
    obs = load(a)
    sc = bpy.context.scene
    print(n, len(obs), 'objects', [o.name for o in obs][:12], flush=True)
    groups = {}
    for o in obs:
        groups.setdefault(o.name.split('_LOD')[0], []).append(o)
    if len(obs) > 1:                             # several plants laid out side by side: use the biggest one
        best = max(obs, key=lambda o: o.dimensions.z * (0 if 'LOD' in o.name and 'LOD0' not in o.name and 'LOD1' not in o.name else 1))
        for o in obs:
            if o is not best:
                bpy.data.objects.remove(o)
        obs = [best]
    o = obs[0]
    o.parent = None
    bpy.context.view_layer.update()
    c = [o.matrix_world @ Vector(b) for b in o.bound_box]
    lo = Vector([min(p[i] for p in c) for i in range(3)]); hi = Vector([max(p[i] for p in c) for i in range(3)])
    piv = bpy.data.objects.new('piv', None); sc.collection.objects.link(piv)
    o.location -= Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z)); o.parent = piv
    k = height / (hi.z - lo.z); piv.scale = (k, k, k)
    half = max((hi.x - lo.x), (hi.y - lo.y)) * k / 2 * 1.08
    if mode:
        for mt in {s.material for s in o.material_slots if s.material}:
            nt = mt.node_tree; b = next((x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED'), None)
            if not b: continue
            inp = b.inputs['Base Color']; mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'
            if inp.links: nt.links.new(inp.links[0].from_socket, mix.inputs[6])
            else: mix.inputs[6].default_value = inp.default_value
            if mode == 'snow':
                g = nt.nodes.new('ShaderNodeNewGeometry'); s = nt.nodes.new('ShaderNodeSeparateXYZ'); r = nt.nodes.new('ShaderNodeMapRange')
                nt.links.new(g.outputs['Normal'], s.inputs[0]); nt.links.new(s.outputs[2], r.inputs[0]); r.inputs[1].default_value, r.inputs[2].default_value = .05, .45; nt.links.new(r.outputs[0], mix.inputs[0]); mix.inputs[7].default_value = (.86, .9, .96, 1)
            else:
                al = b.inputs['Alpha']
                if al.links:                     # needles have burned away
                    nt.links.remove(al.links[0]); al.default_value = 0
                mix.inputs[0].default_value = .9; mix.inputs[7].default_value = (.012, .010, .009, 1)
            nt.links.new(mix.outputs[2], inp)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = next(x for x in w.node_tree.nodes if x.type == 'BACKGROUND'); env = w.node_tree.nodes.new('ShaderNodeTexEnvironment'); env.image = bpy.data.images.load(hdri)
    w.node_tree.links.new(env.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = .8
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy, sun.data.angle = 4.5, .02; sun.data.color = (1, .94, .84); sun.rotation_euler = SUN.to_track_quat('Z', 'Y').to_euler(); sc.collection.objects.link(sun)
    bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=60); me = bpy.data.meshes.new('g'); bm.to_mesh(me); gnd = bpy.data.objects.new('g', me); sc.collection.objects.link(gnd); gnd.is_shadow_catcher = True
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cam.data.type = 'ORTHO'; sc.collection.objects.link(cam); sc.camera = cam
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 24; sc.cycles.use_denoising = True; sc.render.threads_mode, sc.render.threads = 'FIXED', 1
    sc.render.film_transparent = True; sc.cycles.transparent_max_bounces = 16; sc.view_settings.view_transform = 'Standard'
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    # the billboard card stands upright in the game: height covers what the tilted camera sees
    vis = height * cos(rad(PITCH)) + 2 * half * sin(rad(PITCH)); size = max(vis, 2 * half) * 1.04
    sh = max(height * 1.1, half * 2) * 1.35
    for v in range(views):
        piv.rotation_euler = (0, 0, rad(v * 360 / views + 17))
        sc.render.resolution_x = sc.render.resolution_y = px
        d = Vector((0, -cos(rad(PITCH)), sin(rad(PITCH)))); cam.data.ortho_scale = size
        up = Vector((0, sin(rad(PITCH)), cos(rad(PITCH))))
        ctr = Vector((0, 0, 0)) + up * (size / 2 - half * sin(rad(PITCH)) * 1.02)
        cam.location = ctr + d * 50; cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); cam.data.clip_end = 200
        gnd.hide_render = True; o.visible_camera = True
        sc.render.filepath = f'{out}/{n}_{v}.png'; bpy.ops.render.render(write_still=True)
        gnd.hide_render = False; o.visible_camera = False
        cam.data.ortho_scale = sh * 2; cam.location = (0, 0, 60); cam.rotation_euler = (0, 0, 0); sc.render.resolution_x = sc.render.resolution_y = px // 2
        sc.render.filepath = f'{out}/{n}_{v}s.png'; bpy.ops.render.render(write_still=True)
    json.dump(dict(size=size, base=half * sin(rad(PITCH)) * 1.02, shadow=sh * 2, half=half), open(f'{out}/{n}.json', 'w'))
    print('TREE', n, flush=True)


for n in names:
    if n in SCAN: scan(n)
    elif n in BUILD: building(n, *BUILD[n])
    else: tree(n)
