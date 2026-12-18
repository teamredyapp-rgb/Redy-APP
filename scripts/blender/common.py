"""Shared steps for building assets/models/body.glb.

All coordinates are APP SPACE, in metres: +X is the body's left, +Y up, +Z the way it faces, feet at Y = 0.
Only the left half is modelled; finish() mirrors it.

  1. load()     the left half of a real male body (assets/body_male.npz, see prepare_body.py)
  2. macro()    moves it to the target build: shoulders out, waist in, arms out and thicker (sculpt/macro.json)
  3. sculpt()   swells (soft bulk), forms (round muscle bellies) and cuts (the furrows between muscles), drawn as curves in sculpt/*.json
  4. finish()   thins the mesh, cuts it into the named muscles along the furrows, bakes shade, mirrors

Curves are drawn as seen by a camera turned `view` degrees around the body: 0 = front, 90 = the body's left
side, 180 = back. Points are [u, y]: u = metres to the right IN THE PICTURE from the body's middle, y = height.
So the left half of the body has u > 0 from the front and u < 0 from the back.
"""

import glob
import heapq
import json
import math
import os

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
REGIONS = ['torso_front', 'back', 'shoulders_arms', 'forearms', 'legs']


def read(name):
    with open(os.path.join(HERE, 'sculpt', name + '.json'), encoding='utf-8') as f:
        return json.load(f)


def smoothstep(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


# ---------------------------------------------------------------- mesh helpers

def normals(P, T):
    a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]
    f = np.cross(b - a, c - a)
    n = np.zeros_like(P)
    for k in range(3):
        np.add.at(n, T[:, k], f)
    n[P[:, 0] == 0, 0] = 0  # on the centre line the surface cannot lean sideways
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def edges(T):
    e = np.sort(np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), axis=1)
    return np.unique(e, axis=0)


def relax(F, E, passes, middle=None):
    """Average a per-vertex field with its neighbours. For points and directions, pass the vertices on the
    centre line as `middle`: their sideways part stays 0, as it would with the other half of the body there."""
    F = F.copy()
    count = np.zeros(len(F))
    np.add.at(count, E[:, 0], 1)
    np.add.at(count, E[:, 1], 1)
    count = np.maximum(count, 1).reshape((-1,) + (1,) * (F.ndim - 1))
    for _ in range(passes):
        s = np.zeros_like(F)
        np.add.at(s, E[:, 0], F[E[:, 1]])
        np.add.at(s, E[:, 1], F[E[:, 0]])
        F = 0.5 * F + 0.5 * s / count
        if middle is not None:
            F[middle, 0] = 0
    return F


def soft_normals(P, T, passes=12):
    """Normals without the fine detail, so moving along them never folds the skin."""
    n = relax(normals(P, T), edges(T), passes, P[:, 0] == 0)
    return n / np.linalg.norm(n, axis=1, keepdims=True)


def subdivide(P, T, *fields):
    """Split every triangle in four. Extra per-vertex fields are averaged."""
    E = edges(T)
    n = len(P)
    key = E[:, 0].astype(np.int64) * n + E[:, 1]

    def mid(a, b):
        return n + np.searchsorted(key, np.minimum(a, b).astype(np.int64) * n + np.maximum(a, b))

    a, b, c = T.T
    ab, bc, ca = mid(a, b), mid(b, c), mid(c, a)
    T2 = np.vstack([np.column_stack(t) for t in ((a, ab, ca), (ab, b, bc), (ca, bc, c), (ab, bc, ca))])
    grow = lambda F: np.concatenate([F, (F[E[:, 0]] + F[E[:, 1]]) / 2])
    return [grow(P), T2] + [grow(f) for f in fields]


def bvh(P, T):
    return BVHTree.FromPolygons(P.tolist(), T.tolist())


# ---------------------------------------------------------------- 1. and 2. the body and its build

def load():
    d = np.load(os.path.join(HERE, 'assets', 'body_male.npz'))
    return d['verts'].astype(np.float64), d['tris'].astype(np.int64), d['from_hand'].astype(np.float64)


def eyeballs():
    """Two plain spheres for the eye sockets, as points and triangles."""
    x, y, z, r = np.load(os.path.join(HERE, 'assets', 'body_male.npz'))['eyeball']
    move = read('macro')['eyes']  # where macro() takes the sockets
    x, y, z, r = x * move['x'], move['y'], 0.03 + (z - 0.03) * read('macro')['head_depth'], r * move['size']
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=float(r))
    V = np.array([v.co[:] for v in bm.verts])
    F = np.array([[v.index for v in f.verts] for f in bm.faces])
    bm.free()
    return np.vstack([V + [x, y, z], V + [-x, y, z]]), np.vstack([F, F + len(V)])


def macro(P, T, from_hand):
    """Proportions: the outline is remapped height by height, and the arm is thickened and swung out."""
    cfg = read('macro')
    arm = cfg['arm']
    w = smoothstep((arm['ends'][1] - from_hand) / (arm['ends'][1] - arm['ends'][0]))[:, None]  # 1 on the arm, 0 on the trunk

    source, target = (np.array(cfg[k], float)[::-1] for k in ('source', 'target'))
    ys = np.linspace(0, 1.85, 600)

    def table(x, v, sigma=8):  # smoothed, so no step shows where two rows meet
        k = np.exp(-0.5 * (np.arange(-40, 41) / sigma) ** 2)
        ends = np.pad(np.interp(ys, x, v), 40, mode='reflect', reflect_type='odd')
        return np.convolve(ends, k / k.sum(), 'valid')

    in0, out0, in1, out1 = (table(t[:, 0], t[:, i]) for t in (source, target) for i in (1, 2))
    lift = table(*zip(*cfg['heights']), sigma=14)

    def warp(p):
        y = np.interp(p[:, 1], ys, lift)
        a0, b0 = np.interp(p[:, 1], ys, in0), np.interp(p[:, 1], ys, out0)
        a1, b1 = np.interp(y, ys, in1), np.interp(y, ys, out1)
        t = (p[:, 0] - a0) / (b0 - a0)
        x = np.where(t > 0, a1 + t * (b1 - a1), p[:, 0] * np.where(a0 > 1e-6, a1 / np.maximum(a0, 1e-6), 1))
        return np.column_stack([np.where(p[:, 0] == 0, 0, np.maximum(x, 0)), y, p[:, 2] + (p[:, 2] - 0.03) * (cfg['head_depth'] - 1) * smoothstep((y - 1.54) / 0.08)])

    trunk = warp(P)
    # The arm: thicken it around its own axis, then swing it at the shoulder
    bins = np.arange(0.0, 0.72, 0.03)
    axis = np.array([P[(from_hand >= b) & (from_hand < b + 0.03)].mean(0) for b in bins])
    mid = np.column_stack([np.interp(from_hand, bins + 0.015, axis[:, k]) for k in range(3)])
    girth = np.interp(from_hand, *zip(*arm['girth']))[:, None]
    limb = mid + (P - mid) * girth
    joint = np.array([arm['joint']])
    a = math.radians(arm['swing'])
    r = (limb - joint) * arm['length']
    limb = np.column_stack([r[:, 0] * math.cos(a) - r[:, 1] * math.sin(a), r[:, 0] * math.sin(a) + r[:, 1] * math.cos(a), r[:, 2]]) + warp(joint)
    # Then its outline is fitted height by height like the trunk's, measured on the arm itself
    want = np.array(arm['outline'], float)[::-1]
    heights = np.arange(0.9, 1.4, 0.01)
    pure = from_hand < 0.66
    have = np.array([[f(limb[pure & (np.abs(limb[:, 1] - y) < 0.008), 0]) for f in (np.min, np.max)] for y in heights])
    have = np.column_stack([np.convolve(np.pad(h, 2, mode='edge'), np.ones(5) / 5, 'valid') for h in have.T])
    y = np.clip(limb[:, 1], want[0, 0], want[-1, 0])  # the hand and the shoulder follow the nearest end
    a0, b0 = (np.interp(y, heights, h) for h in have.T)
    a1, b1 = np.interp(y, want[:, 0], want[:, 1]), np.interp(y, want[:, 0], want[:, 2])
    size = (b1 - a1) / (b0 - a0)
    size = 1 + (size - 1) * smoothstep((limb[:, 1] - want[0, 0] + 0.05) / 0.05)  # hands keep their size
    limb = np.column_stack([(a1 + b1) / 2 + (limb[:, 0] - (a0 + b0) / 2) * size, limb[:, 1], limb[:, 2]])
    out = trunk * (1 - w) + limb * w
    out[P[:, 0] == 0, 0] = 0
    return out


# ---------------------------------------------------------------- 3. sculpting

def camera(view):
    """(direction toward the camera, the picture's right) for a camera turned `view` degrees."""
    a = math.radians(view)
    return np.array([math.sin(a), 0, math.cos(a)]), np.array([math.cos(a), 0, -math.sin(a)])


class Skin:
    """The surface the curves are drawn on."""

    def __init__(self, P, T, from_hand):
        self.P, self.T = P, T
        self.N = soft_normals(P, T)
        mean = from_hand[T].mean(1)
        self.tree = {None: bvh(P, T), 'arm': bvh(P, T[mean < 0.72]), 'body': bvh(P, T[mean > 0.66])}

    def curve(self, c, label=''):
        """A drawn curve as dense points on the skin: positions, normals, strength along it."""
        pts = np.array([[*p, 1.0][:3] for p in c['points']], float)
        if len(pts) > 1:  # Catmull-Rom through the points
            q = np.vstack([2 * pts[0] - pts[1], pts, 2 * pts[-1] - pts[-2]])
            dense = []
            for i in range(1, len(q) - 2):
                n = max(2, int(np.linalg.norm(q[i + 1, :2] - q[i, :2]) / 0.003))
                t = np.linspace(0, 1, n, endpoint=False)[:, None]
                dense.append(0.5 * (2 * q[i] + (q[i + 1] - q[i - 1]) * t + (2 * q[i - 1] - 5 * q[i] + 4 * q[i + 1] - q[i + 2]) * t ** 2
                                    + (3 * q[i] - q[i - 1] - 3 * q[i + 1] + q[i + 2]) * t ** 3))
            pts = np.vstack(dense + [pts[-1:]])
        toward, right = camera(c.get('view', 0))
        tree = self.tree[c.get('part')]
        pos, nrm, k = [], [], []
        for u, y, s in pts:
            o = right * u + toward * 2
            o[1] += y
            if abs(o[0]) < 5e-4 and abs(toward[0]) < 1e-6:
                o[0] = 5e-4  # a ray exactly on the centre line can slip past the edge of the half body
            hit = tree.ray_cast(Vector(o), Vector(-toward), 4.0)
            if hit[0] is not None:
                pos.append(hit[0][:])
                nrm.append(self.N[self.T[0, 0]] if hit[2] is None else hit[1][:])
                k.append(max(s, 0.0))
        if len(pos) < len(pts):
            print(f'  WARN {label}: {len(pts) - len(pos)} of {len(pts)} points miss the body')
        if not pos:
            return None
        pos, nrm, k = np.array(pos), np.array(nrm), np.array(k)
        along = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pos, axis=0), axis=1))]
        fade = c.get('fade', [0.02, 0.02])  # metres over which each end dies away
        if len(pos) > 1:
            k = k * smoothstep((along + 1e-4) / max(fade[0], 1e-4)) * smoothstep((along[-1] - along + 1e-4) / max(fade[1], 1e-4))
        return pos, nrm, k


def to_curve(P, N, curve, reach):
    """For the vertices near a curve: (indices, distance, strength there)."""
    pos, nrm, k = curve
    near = np.flatnonzero(np.all((P > pos.min(0) - reach) & (P < pos.max(0) + reach), axis=1))
    if not len(near):
        return near, *(np.zeros(0),) * 2
    best, seg, tt = np.full(len(near), np.inf), np.zeros(len(near), int), np.zeros(len(near))
    p = P[near]
    a, b = (pos[:-1], pos[1:]) if len(pos) > 1 else (pos, pos)
    for i in range(len(a)):
        ab = b[i] - a[i]
        t = np.clip((p - a[i]) @ ab / max(ab @ ab, 1e-12), 0, 1)
        d = np.linalg.norm(p - a[i] - t[:, None] * ab, axis=1)
        m = d < best
        best[m], seg[m], tt[m] = d[m], i, t[m]
    nxt = np.minimum(seg + 1, len(pos) - 1)
    facing = smoothstep(((N[near] * nrm[seg]).sum(1) + 0.15) / 0.45)  # never reaches through to the far side or a neighbouring limb
    strength = (k[seg] * (1 - tt) + k[nxt] * tt) * facing
    ok = best < reach
    return near[ok], best[ok], strength[ok]


def swell(P, T, from_hand, items):
    """Bulk: each swell raises (or with a negative amount lowers) the skin around a curve."""
    skin = Skin(P, T, from_hand)
    h = np.zeros(len(P))
    for i, s in enumerate(items):
        c = skin.curve({'fade': [0, 0], **s}, f"swell {s.get('name', i)}")
        if c:
            r = s['r'] / 1000
            v, d, k = to_curve(P, skin.N, c, r)
            h[v] += s['amount'] / 1000 * k * (1 - (d / r) ** 2) ** 2
    return P + skin.N * h[:, None]


def form(P, T, from_hand, items):
    """Round muscle bellies. Each form is a solid spindle lying under the skin along a curve; the skin is pushed out
    onto it where it is deeper than the skin, so the muscle gets a truly round section instead of a bump.

    Points are [u, y, radius in mm]. `bulge` (mm) is how far the spindle stands out of the present skin along its
    middle, easing to nothing at both ends over `fade` (metres). `blend` (mm, default 6) softens the join.
    Keep radii under 90 mm, and let them change by less than half a millimetre per millimetre of curve: both fold the mesh."""
    E = edges(T)
    for i, s in enumerate(items):  # one after the other: a later form sits on the earlier ones
        skin = Skin(P, T, from_hand)
        c = skin.curve({'fade': [0.03, 0.03], **s, 'points': [[u, y] for u, y, _r in s['points']]}, f"form {s.get('name', i)}")
        if not c or len(c[0]) < 2:
            continue
        pos, nrm, k = c
        ys = np.array(s['points'], float)
        along = np.linspace(0, 1, len(pos))
        knots = np.r_[0, np.cumsum(np.linalg.norm(np.diff(ys[:, :2], axis=0), axis=1))]
        radius = np.interp(along, knots / knots[-1], ys[:, 2]) / 1000
        inward = relax(nrm, np.column_stack([np.arange(len(pos) - 1), np.arange(1, len(pos))]), 30)
        inward /= np.linalg.norm(inward, axis=1, keepdims=True)
        axis = pos - inward * (radius - s['bulge'] / 1000 * k)[:, None]  # the spindle sinks under the skin toward its ends
        near = np.flatnonzero(np.all((P > axis.min(0) - 0.09) & (P < axis.max(0) + 0.09), axis=1))
        p = P[near]
        best, at, rad = np.full(len(near), np.inf), np.zeros_like(p), np.zeros(len(near))
        for a, b, ra, rb in zip(axis[:-1], axis[1:], radius[:-1], radius[1:]):
            ab = b - a
            t = np.clip((p - a) @ ab / max(ab @ ab, 1e-12), 0, 1)
            q = a + t[:, None] * ab
            d = np.linalg.norm(p - q, axis=1) - (ra + (rb - ra) * t)
            m = d < best
            best[m], at[m], rad[m] = d[m], q[m], (ra + (rb - ra) * t)[m]
        out = p - at
        out /= np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-9)
        soft = s.get('blend', 6) / 1000
        push = soft * np.logaddexp(0, -best / soft) - soft * np.logaddexp(0, -0.02 / soft)
        push = np.clip(push, 0, 0.04) * smoothstep(((skin.N[near] * out).sum(1) - 0.05) / 0.4) * smoothstep((0.03 - best) / 0.02)
        if s.get('part') == 'arm':
            push *= smoothstep((0.80 - from_hand[near]) / 0.08)
        step = np.zeros_like(P)
        step[near] = out * push[:, None]
        P = P + relax(step, E, 10, P[:, 0] == 0)  # evens out the push, so no ledge or stretch mark shows
    return P


def cut(P, N, skin, items):
    """Furrows between muscles. Returns the sharp crease to add (metres, negative), how strongly each vertex is
    held down by a furrow (0 to 1), which is what inflate() puffs the muscles up between, and how strongly it
    is a border between two muscles (0 to 1), which is where finish() splits them.

    `depth` (mm) is the crease itself, `width` (mm) its half width, `hold` (0 to 1) how firmly it separates the
    muscles on either side: 1 a full valley, 0.3 a faint line inside one muscle. A wide cut has a soft, round floor. Cuts that cross do not add up.
    `border` (0 to 1, default the hold) makes a cut split two muscles for lighting where its hold is too weak to
    do so: two muscles that flow into each other with no valley still light up separately."""
    crease, hold, border = np.zeros(len(P)), np.zeros(len(P)), np.zeros(len(P))
    for i, s in enumerate(items):
        c = skin.curve(s, f"cut {s.get('name', i)}")
        if not c:
            continue
        w = s.get('width', 3) / 1000
        v, d, k = to_curve(P, N, c, max(4 * w, 0.012))
        crease[v] = np.maximum(crease[v], k * s.get('depth', 2) / 1000 * np.exp(-d / w))
        near = k * np.exp(-(d / max(0.0025, 0.8 * w)) ** 2)
        hold[v] = np.maximum(hold[v], near * s.get('hold', 1))
        border[v] = np.maximum(border[v], near * max(s.get('hold', 1), s.get('border', 0)))
    return -crease, hold, border


def inflate(P, T, hold, reach, passes=120):
    """Blow the skin up like a membrane pinned down at the furrows: 0 in a furrow, rising to 1 over about `reach` metres.

    Solves (reach^2 * Laplacian + 1 + K * hold) h = 1 by conjugate gradients. Then takes away the local average,
    so muscles bulge out and furrows sink in but the body keeps its size, and plain skin does not move."""
    n = len(P)
    I, J, W = [], [], []
    mass = np.zeros(n)
    for k in range(3):
        a, b, c = T[:, k], T[:, (k + 1) % 3], T[:, (k + 2) % 3]
        u, v = P[b] - P[a], P[c] - P[a]
        area2 = np.maximum(np.linalg.norm(np.cross(u, v), axis=1), 1e-12)
        I.append(b), J.append(c), W.append(np.clip((u * v).sum(1) / area2, 0.02, 10) / 2)
        mass += np.bincount(a, area2 / 6, n)
    I, J, W = np.concatenate(I), np.concatenate(J), np.concatenate(W)

    def solve(length, pin, rhs):
        diag = mass * (1 + pin)
        apply = lambda x: diag * x + length ** 2 * (np.bincount(I, W * (x[I] - x[J]), n) + np.bincount(J, W * (x[J] - x[I]), n))
        pre = 1 / (diag + length ** 2 * (np.bincount(I, W, n) + np.bincount(J, W, n)))
        x = rhs / (mass * (1 + pin))
        r = rhs - apply(x)
        z = pre * r
        p, rz = z, r @ z
        for _ in range(passes):
            q = apply(p)
            step = rz / (p @ q)
            x, r = x + step * p, r - step * q
            z = pre * r
            rz, old = r @ z, rz
            p = z + rz / old * p
        return x

    h = solve(reach, 400 * hold ** 2, mass)
    return h - solve(reach * 2, 0, mass * h)


# ---------------------------------------------------------------- channels: how far the skin dips under a limb's outline

# Distance along the skin from the fingertips: up to CLEAR it is plain arm, from JOIN on it is the join with the trunk
# (the armpit, and the edges of the shoulder against chest and back), which is a fold and not a channel. The outward
# face of the shoulder cap (within about 65 degrees of straight out) still counts as arm, up to CAP.
CLEAR, JOIN, CAP = 0.60, 0.64, 0.72


class Limb:
    """Slices across a limb. `a` and `b` are two points on its axis; `pick` marks the vertices that may belong to it.

    In a slice, u points to the limb's outer side for an arm or leg and v to the back. The outline of a slice is
    its convex hull: the tight band a tape measure would follow. A channel is skin that lies under that band."""

    def __init__(self, P, T, pick, a, b):
        a, b = np.array(a, float), np.array(b, float)
        self.o, self.length = a, float(np.linalg.norm(b - a))
        self.d = (b - a) / self.length
        self.u = np.cross(self.d, (0, 0, 1.0))
        self.u /= np.linalg.norm(self.u)
        self.v = np.cross(self.d, self.u)
        self.T = T[pick[T].all(1)]
        self.s = (P - self.o) @ self.d
        self.flat = np.column_stack([(P - self.o) @ self.u, (P - self.o) @ self.v])
        self.low, self.high = self.s[self.T].min(1), self.s[self.T].max(1)

    def slice(self, t, *fields):
        """The exact cross-section at distance t along the axis: its 2D points, then each field's value at them.
        Only the piece that holds the outermost point is kept, so a slice of the arm never includes the chest."""
        s = self.s
        at, links = {}, []
        for tri in self.T[(self.low < t) & (self.high > t)].tolist():
            ends = []
            for i, j in ((tri[0], tri[1]), (tri[1], tri[2]), (tri[2], tri[0])):
                if (s[i] - t) * (s[j] - t) < 0:
                    ends.append(at.setdefault((i, j) if i < j else (j, i), len(at)))
            if len(ends) == 2:
                links.append(ends)
        if not at:
            return [np.zeros((0, 2))] + [f[:0] for f in fields]
        i, j = np.array(list(at)).T
        w = ((t - s[i]) / (s[j] - s[i]))[:, None]
        mix = lambda f: (f[i].reshape(len(i), -1) * (1 - w) + f[j].reshape(len(i), -1) * w).reshape((len(i),) + f.shape[1:])
        q = mix(self.flat)
        group = list(range(len(at)))

        def root(k):
            while group[k] != k:
                group[k] = group[group[k]]
                k = group[k]
            return k

        for a, b in links:
            group[root(a)] = root(b)
        group = np.array([root(k) for k in range(len(at))])
        keep = group == group[q[:, 0].argmax()]
        return [q[keep]] + [mix(f)[keep] for f in fields]

    @staticmethod
    def counts(q, from_hand):
        """How much each point of an arm slice counts as arm skin (1) rather than its join with the trunk (0)."""
        off_outward = np.degrees(np.abs(np.arctan2(q[:, 1], q[:, 0])))  # 0 = straight out from the axis, 180 = toward the trunk
        return np.maximum(smoothstep((JOIN - from_hand) / (JOIN - CLEAR)), smoothstep((85 - off_outward) / 20) * smoothstep((CAP - from_hand) / 0.03))

    @staticmethod
    def hull(q):
        """Corners of the convex hull, counter-clockwise."""
        q = sorted(map(tuple, q))

        def half(pts):
            h = []
            for c in pts:
                while len(h) > 1 and (h[-1][0] - h[-2][0]) * (c[1] - h[-2][1]) - (h[-1][1] - h[-2][1]) * (c[0] - h[-2][0]) <= 0:
                    h.pop()
                h.append(c)
            return h[:-1]

        return np.array(half(q) + half(q[::-1]))

    @staticmethod
    def under(q, h):
        """For 2D points: depth under the hull h (0 on it or outside), and the direction straight out through its nearest side."""
        side = np.roll(h, -1, 0) - h
        out = np.column_stack([side[:, 1], -side[:, 0]])
        out /= np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-12)
        dist = (q @ out.T) - (h * out).sum(1)  # point k against side i
        return np.maximum(-dist.max(1), 0), out[dist.argmax(1)]


def sculpt():
    """The finished high-detail left half: points, triangles, groove strength, from_hand."""
    P, T, hand = load()
    P = macro(P, T, hand)
    # Wear the source body's own soft muscle hints away, so they do not fight the sculpted ones
    keep = np.maximum.reduce([smoothstep((P[:, 1] - 1.56) / 0.04), smoothstep((0.16 - P[:, 1]) / 0.05), smoothstep((0.19 - hand) / 0.04)])
    calm = relax(P, edges(T), read('macro')['calm'], P[:, 0] == 0)
    P = P * keep[:, None] + calm * (1 - keep[:, None])
    files = [read(r) for r in REGIONS if os.path.exists(os.path.join(HERE, 'sculpt', r + '.json'))]
    base = read('macro')
    P = swell(P, T, hand, base.get('swells', []))
    P = swell(P, T, hand, [s for f in files for s in f.get('swells', [])])
    P = form(P, T, hand, [s for f in files for s in f.get('forms', [])])
    skin = Skin(P, T, hand)
    P2, T2, hand2, N2 = subdivide(P, T, hand, skin.N)
    N2 /= np.linalg.norm(N2, axis=1, keepdims=True)
    N2[P2[:, 0] == 0, 0] = 0
    crease, groove, skin.border = cut(P2, N2, skin, [s for f in files for s in f.get('cuts', [])])
    puff = base['puff']
    h = crease + sum(height / 1000 * inflate(P2, T2, groove, reach / 1000) for height, reach in puff['layers'])
    E2 = edges(T2)
    h = relax(h, E2, 4)
    P2 = P2 + N2 * h[:, None]
    P2[:, 0] = np.maximum(P2[:, 0], 0)
    # The source mesh is uneven along the spine: smooth a narrow strip there, or the furrow shows notches
    strip = (np.exp(-(P2[:, 0] / 0.005) ** 2) * (P2[:, 2] < 0) * smoothstep((P2[:, 1] - 0.95) / 0.05) * smoothstep((1.6 - P2[:, 1]) / 0.05))[:, None]
    P2 = P2 * (1 - strip) + relax(P2, E2, 8, P2[:, 0] == 0) * strip
    return P2, T2, groove, skin


# ---------------------------------------------------------------- Blender objects and renders

def to_bl(P):
    return np.column_stack([P[:, 0], -P[:, 2], P[:, 1]])


def new_object(name, P, T):
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(P))
    me.vertices.foreach_set('co', to_bl(P).ravel())
    me.loops.add(len(T) * 3)
    me.loops.foreach_set('vertex_index', T.ravel().astype(np.int32))
    me.polygons.add(len(T))
    me.polygons.foreach_set('loop_start', np.arange(0, len(T) * 3, 3, dtype=np.int32))
    me.polygons.foreach_set('use_smooth', np.ones(len(T), bool))
    me.update(calc_edges=True)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def mirrored(P, T):
    """Both halves in one mesh, sharing the vertices on the centre line."""
    off = P[:, 0] != 0
    idx = np.arange(len(P))
    idx[off] = len(P) + np.arange(off.sum())
    return np.vstack([P, P[off] * [-1, 1, 1]]), np.vstack([T, idx[T][:, ::-1]])


def render(path, view=0, box=(-0.6, 0.6, 0, 1.85), px=1000, background=(0.93, 0.93, 0.95), color='OBJECT'):
    """Orthographic clay render. box = u0, u1, y0, y1 in metres, px = picture height."""
    sc = bpy.context.scene
    cam = bpy.data.objects.get('_cam')
    if cam is None:
        cam = bpy.data.objects.new('_cam', bpy.data.cameras.new('_cam'))
        sc.collection.objects.link(cam)
    toward, right = camera(view)
    u0, u1, y0, y1 = box
    at = right * (u0 + u1) / 2 + toward * 5
    cam.location = (at[0], -at[2], (y0 + y1) / 2)
    cam.rotation_euler = (math.pi / 2, 0, math.radians(view))
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = max(u1 - u0, y1 - y0)
    cam.data.clip_end = 50
    sc.camera = cam
    r = sc.render
    r.engine = 'BLENDER_WORKBENCH'
    r.resolution_x, r.resolution_y, r.resolution_percentage = round(px * (u1 - u0) / (y1 - y0)), px, 100
    sh = sc.display.shading
    sh.light, sh.studio_light, sh.color_type = 'MATCAP', 'basic_bright.exr', color
    sh.show_cavity, sh.cavity_type = True, 'WORLD'
    sh.cavity_valley_factor, sh.cavity_ridge_factor = 1.0, 0.2
    sh.show_shadows = False
    sh.show_specular_highlight = False
    sh.background_type, sh.background_color = 'VIEWPORT', background
    sc.display.render_aa = '8'
    sc.display.matcap_ssao_distance = 0.03
    sc.view_settings.view_transform = 'Standard'
    r.image_settings.file_format = 'PNG'
    r.filepath = os.path.abspath(path)
    bpy.ops.render.render(write_still=True)
