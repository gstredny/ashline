"""python build.py <out dir> <hdri> <samples> name...   Builds, bakes, exports and renders an icon for each model."""
import sys, os, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import army
out, hdri, spp, names = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4:]
for n in names:
    t = time.time()
    m = army.ALL[n]()
    m.join(); m.unwrap(); m.bake(out, spp); m.export(out)
    m.dress(out)
    if n in ('rifle', 'rocket', 'conscript', 'breaker'):
        import math
        g = m.obs['gun']; g.location = (.1, -.12, -.02)
        for k, s in (('L', 1), ('R', -1)):
            pass
    m.icon(f'{out}/{n}_icon.png', hdri, yaw=-38, pitch=28)
    print('BUILT', n, round(time.time() - t, 1), 's', flush=True)
