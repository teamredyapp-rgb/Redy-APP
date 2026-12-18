"""Measures the sculpt: the outline seen from the front against the target picture, limb girths against a lean,
muscular man of 1.80 m, and channels. Widths alone miss thickness from front to back; the girths catch it.

A channel is skin that dips under a limb's outer outline (the band a tape measure would follow) in a slice
across the limb. Slices are 1 cm apart. The armpit and the shoulder join are folds, not channels, and are left out.

  blender -b --factory-startup -P scripts/blender/measure.py [-- LEVEL_MM [SECTIONS.pkl]]

LEVEL_MM (default 4): every place deeper than this is listed. SECTIONS.pkl: also save every slice, for drawing.
"""
import os
import pickle
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np  # noqa: E402

import common as C  # noqa: E402

# height: outer edge of the figure from the front in target-front.png, metres from the middle
SHOULDER = {1.49: .205, 1.48: .225, 1.47: .243, 1.46: .252, 1.45: .260, 1.44: .267, 1.43: .272, 1.42: .277, 1.41: .280, 1.40: .283, 1.39: .286, 1.38: .288, 1.37: .288, 1.36: .288, 1.35: .287, 1.34: .290, 1.33: .302, 1.32: .310, 1.30: .320}
LEG_OUT = {.95: .163, .90: .180, .85: .198, .80: .207, .74: .211, .65: .197, .59: .193, .52: .203, .46: .228, .40: .236, .32: .228, .25: .220}
LEG_IN = {.76: .026, .70: .047, .65: .057, .59: .067, .54: .082, .50: .104, .46: .099, .42: .094, .38: .096, .34: .116, .28: .136}
# name: point on the limb's axis, direction of the axis, centimetres expected around it
GIRTH = {
    'neck': ((0, 1.575, .005), (0, 1, 0), (40, 43)), 'chest': ((0, 1.34, .02), (0, 1, 0), (112, 120)), 'waist': ((0, 1.12, .02), (0, 1, 0), (78, 84)),
    'hips': ((0, .93, .0), (0, 1, 0), (96, 102)), 'thigh': ((.12, .80, .0), (.05, 1, 0), (60, 65)), 'mid thigh': ((.13, .70, .01), (.05, 1, 0), (54, 59)),
    'knee': ((.145, .565, .0), (0, 1, 0), (37, 40)), 'calf': ((.165, .41, -.04), (0, 1, 0), (39, 43)), 'ankle': ((.18, .20, -.05), (0, 1, 0), (22, 25)),
    'upper arm': ((.262, 1.275, -.01), (-.5, 1, 0), (39, 43)), 'upper arm low': ((.298, 1.215, -.005), (-.5, 1, 0), (32, 36)),
    'forearm': ((.352, 1.135, .01), (-.55, 1, -.25), (31, 34)), 'wrist': ((.462, .965, .06), (-.45, 1, -.4), (17, 19)),
}


def hull(p):
    p = sorted(map(tuple, p))
    def half(q):
        h = []
        for c in q:
            while len(h) > 1 and (h[-1][0] - h[-2][0]) * (c[1] - h[-2][1]) - (h[-1][1] - h[-2][1]) * (c[0] - h[-2][0]) <= 0:
                h.pop()
            h.append(c)
        return h[:-1]
    h = np.array(half(p) + half(p[::-1]))
    return np.linalg.norm(h - np.roll(h, 1, 0), axis=1).sum(), h


P, T, _groove, skin = C.sculpt()
hand = C.subdivide(skin.P, skin.T, C.load()[2])[2]
at = lambda y, m: P[m & (np.abs(P[:, 1] - y) < .003), 0]
body = hand > .75
for name, table, pick, mask in (('SHOULDER outer', SHOULDER, np.max, body | True), ('LEG outer', LEG_OUT, np.max, body), ('LEG inner', LEG_IN, np.min, body & (P[:, 0] > 0))):
    print(f'MEASURE {name} (height: sculpt / target, mm wider)', ', '.join(f'{y:.2f}: {pick(at(y, mask)):.3f}/{t:.3f} {1000 * (pick(at(y, mask)) - t) * (1 if pick is np.max else -1):+.0f}' for y, t in table.items()))
for name, (o, d, (lo, hi)) in GIRTH.items():
    o, d = np.array(o, float), np.array(d, float)
    d /= np.linalg.norm(d)
    arm = 'arm' in name or name == 'wrist'
    limb = hand < (.68 if arm else 9)
    if not arm:
        limb = hand > .72
    near = limb & (np.abs((P - o) @ d) < .003) & (np.linalg.norm(P - o, axis=1) < (.09 if arm else .14 if o[0] else .085 if name == 'neck' else .4))
    u = np.cross(d, (0, 0, 1.0))
    u /= np.linalg.norm(u)
    q = np.column_stack([(P[near] - o) @ u, (P[near] - o) @ np.cross(d, u)])
    if not o[0]:
        q = np.vstack([q, q * [-1, 1]])
    g, h = hull(q)
    size = h.max(0) - h.min(0)
    print(f'MEASURE girth {name}: {100 * g:.1f} cm (expected {lo} to {hi}), {100 * size[0]:.1f} wide x {100 * size[1]:.1f} deep')


# ---------------------------------------------------------------- channels
# limb: (axis from, axis to, which vertices, name of each side of a slice: outer, back, inner, front)
SIDES = ('outer side', 'back', 'inner side', 'front')
LIMBS = {
    'upper arm and shoulder': ((.3095, 1.180, -.01), (.1595, 1.480, -.01), 'arm'),  # from above the elbow crease to the top of the shoulder cap
    'forearm and elbow': ((.462, .965, .06), (.326, 1.175, -.002), 'arm'),
    'thigh': ((.150, .58, .0), (.122, .84, .0), 'body'),
    'lower leg': ((.180, .16, -.05), (.160, .54, -.03), 'body'),
    'hips and waist': ((0, .90, 0), (0, 1.14, 0), 'trunk'),
    'chest and back': ((0, 1.14, 0), (0, 1.46, 0), 'trunk'),
    'neck': ((0, 1.52, 0), (0, 1.60, 0), 'trunk'),
}
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
level = float(argv[0]) if argv else 4.0
saved, places = {}, []
for name, (a, b, part) in LIMBS.items():
    trunk = part == 'trunk'
    pick = hand < C.CAP if part == 'arm' else hand > (.80 if trunk else .72)
    limb = C.Limb(P, T, pick, a, b)
    rows = []
    for k in range(int(round(limb.length / .01)) + 1):
        t = k * .01
        q, h = limb.slice(t, hand)
        if trunk:  # the other half of the body closes the outline
            q, h = np.vstack([q, q * [-1, 1]]), np.r_[h, h]
        if len(q) < 8:
            continue
        counts = C.Limb.counts(q, h) if part == 'arm' else np.ones(len(q))  # leaves out the armpit and the shoulder's edges
        if (counts > 0).sum() < 8:
            continue
        outline = C.Limb.hull(q[counts > 0])
        depth = C.Limb.under(q, outline)[0] * 1000 * (counts > 0.95)
        mid = (outline.min(0) + outline.max(0)) / 2
        side = (np.round(np.degrees(np.arctan2(q[:, 1] - mid[1], q[:, 0] - mid[0])) / 90) % 4).astype(int)
        y = (limb.o + limb.d * t)[1]
        rows.append((y, [float(depth[side == i].max()) if (side == i).any() else 0.0 for i in range(4)]))
        saved.setdefault(name, []).append((name, y, q, outline, depth / 1000, h))
    if not rows:
        continue
    table = np.array([r[1] for r in rows])
    worst = table.max(1)
    print(f'MEASURE channel {name}: deepest {worst.max():.1f} mm at height {rows[worst.argmax()][0]:.2f} m, {SIDES[table.max(0).argmax()] if not trunk else ("left side", "back", "right side", "front")[table.max(0).argmax()]}'
          f' | every 1 cm from {rows[0][0]:.2f} m up: ' + ' '.join(f'{w:.0f}' for w in worst))
    for i in range(4):  # runs of slices on one side that are deeper than the level
        label = SIDES[i] if not trunk else ('side', 'back', 'side', 'front')[i]
        if trunk and i == 2:
            continue  # the mirror image of side 0
        k = 0
        while k < len(rows):
            if table[k, i] > level:
                e = k
                while e + 1 < len(rows) and table[e + 1, i] > level:
                    e += 1
                places.append((float(table[k:e + 1, i].max()), f'{name}, {label}, height {rows[k][0]:.2f} to {rows[e][0]:.2f} m'))
                k = e
            k += 1
print(f'MEASURE places deeper than {level:g} mm, deepest first:')
for depth, where in sorted(places, reverse=True):
    print(f'MEASURE   {depth:5.1f} mm  {where}')
if len(argv) > 1:
    pickle.dump(saved, open(argv[1], 'wb'))
