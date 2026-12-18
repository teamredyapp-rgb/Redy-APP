"""Last stage: the high-detail sculpt becomes the named, light meshes the app loads."""
import heapq
import math

import bpy
import numpy as np
from mathutils import Vector

import common as C

FURROW_COST = 40  # how much longer a path across a furrow counts


def territories(P, T, groove, skin, entries):
    """For every entry, a soft 0 to 1 field saying how much each vertex belongs to it."""
    E = C.edges(T)
    cost = np.linalg.norm(P[E[:, 0]] - P[E[:, 1]], axis=1) * (1 + FURROW_COST * (groove[E[:, 0]] + groove[E[:, 1]]) / 2)
    order = np.argsort(np.r_[E[:, 0], E[:, 1]], kind='stable')
    to, way = np.r_[E[:, 1], E[:, 0]][order].tolist(), np.r_[cost, cost][order].tolist()
    start = np.r_[0, np.cumsum(np.bincount(E.ravel(), minlength=len(P)))].tolist()
    dist, owner = [math.inf] * len(P), [-1] * len(P)
    heap = []
    for i, e in enumerate(entries):
        for s in e['strokes']:
            c = skin.curve({'fade': [0, 0], **s}, f"muscle {e['name']}")
            if c:
                for v in C.to_curve(P, skin.N2, c, s['r'] / 1000)[0].tolist():
                    if owner[v] == -1:
                        dist[v], owner[v] = 0.0, i
                        heap.append((0.0, v))
    heapq.heapify(heap)
    while heap:
        d, v = heapq.heappop(heap)
        if d > dist[v]:
            continue
        for k in range(start[v], start[v + 1]):
            n, nd = to[k], d + way[k]
            if nd < dist[n]:
                dist[n], owner[n] = nd, owner[v]
                heapq.heappush(heap, (nd, n))
    F = np.eye(len(entries))[np.array(owner)]
    return C.relax(F, E, 60)  # rounds the saw-tooth of the mesh off the borders


def thin(P, T, coarse, triangles, coarse_triangles):
    """Fewer triangles, kept where the form needs them: `coarse_triangles` for the head, hands and feet
    (the vertices marked in `coarse`), the rest of the budget for everything that carries muscle."""
    ob = C.new_object('thin', P, T)
    count = int(coarse[T].all(1).sum())
    left = len(T) - count + coarse_triangles
    for name, where, ratio in (('coarse', coarse, left / len(T)), ('detail', ~coarse, triangles / left)):
        ob.vertex_groups.new(name=name).add(np.flatnonzero(where).tolist(), 1.0, 'REPLACE')
        mod = ob.modifiers.new(name, 'DECIMATE')
        mod.ratio, mod.vertex_group, mod.use_collapse_triangulate = ratio, name, True
    me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    co = np.zeros(len(me.vertices) * 3)
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    me.calc_loop_triangles()
    tri = np.zeros(len(me.loop_triangles) * 3, np.int32)
    me.loop_triangles.foreach_get('vertices', tri)
    bpy.data.objects.remove(ob, do_unlink=True)
    p = np.column_stack([co[:, 0], co[:, 2], -co[:, 1]])
    t = tri.reshape(-1, 3).astype(np.int64)
    # Vertices on the open edge along the middle go back exactly onto the centre plane, where the halves meet
    e = np.sort(np.vstack([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), axis=1)
    u, n = np.unique(e, axis=0, return_counts=True)
    rim = np.unique(u[n == 1])
    rim = rim[p[rim, 0] < 0.004]
    p[rim, 0] = 0
    return p, t


def sample(P, T, at, *fields):
    """Values of per-vertex fields of the detailed mesh at points near its surface."""
    tree = C.bvh(P, T)
    pos = np.zeros_like(at)
    face = np.zeros(len(at), int)
    for i, p in enumerate(at.tolist()):
        hit = tree.find_nearest(Vector(p))
        pos[i], face[i] = hit[0][:], hit[2]
    a, b, c = (P[T[face, k]] for k in range(3))
    area = lambda x, y, z: np.linalg.norm(np.cross(y - x, z - x), axis=1)
    w = np.column_stack([area(pos, b, c), area(pos, c, a), area(pos, a, b)]) + 1e-12
    w /= w.sum(1, keepdims=True)
    out = []
    for f in fields:
        f2 = f.reshape(len(f), -1)
        out.append(sum(f2[T[face, k]] * w[:, [k]] for k in range(3)).reshape((len(at),) + f.shape[1:]))
    return out


def open_sky(P, N, T, rays=40, reach=0.10):
    """Soft shade: the share of nearby directions not blocked by the body itself, for each vertex (0 to 1)."""
    Q, S = C.mirrored(P, T)
    tree = C.bvh(Q, S)
    i = np.arange(rays) + 0.5
    phi, z = i * math.pi * (3 - math.sqrt(5)), np.sqrt(1 - i / rays)  # cosine-weighted, evenly spread
    r = np.sqrt(1 - z * z)
    dirs = np.column_stack([r * np.cos(phi), r * np.sin(phi), z])
    out = np.zeros(len(P))
    for v in range(len(P)):
        n = N[v]
        t = np.cross(n, (0, 1, 0) if abs(n[1]) < 0.9 else (1, 0, 0))
        t /= np.linalg.norm(t)
        D = dirs @ np.vstack([t, np.cross(n, t), n])
        o = Vector(P[v] + n * 0.0015)
        blocked = 0.0
        for d in D.tolist():
            hit = tree.ray_cast(o, Vector(d), reach)
            if hit[0] is not None:
                blocked += 1 - 0.6 * hit[3] / reach
        out[v] = 1 - blocked / rays
    return out


def split(P, T, F, attrs):
    """Cut the mesh where the strongest field changes. Returns {entry: (points, triangles, attrs)}.

    Inside a triangle each field is linear, so the pieces are clean polygons that fit together without a gap."""
    best = F.argmax(1)
    data = np.column_stack([P, attrs])
    pieces = {i: ([], []) for i in range(F.shape[1])}
    same = (best[T[:, 0]] == best[T[:, 1]]) & (best[T[:, 1]] == best[T[:, 2]])
    for i in pieces:
        pieces[i][1].extend(T[same & (best[T[:, 0]] == i)].tolist())
    extra, made = [], {}

    def point(key, value):
        if key not in made:
            made[key] = len(data) + len(extra)
            extra.append(value)
        return made[key]

    for t in T[~same].tolist():
        labels = sorted({int(best[v]) for v in t})
        for l in labels:
            poly = [(v, data[v], F[v]) for v in t]
            for m in labels:
                if m == l or not poly:
                    continue
                new = []
                for (ka, da, fa), (kb, db, fb) in zip(poly, poly[1:] + poly[:1]):
                    a, b = fa[l] - fa[m], fb[l] - fb[m]
                    if a >= 0:
                        new.append((ka, da, fa))
                    if (a > 0 > b) or (a < 0 < b):
                        s = a / (a - b)
                        d = da + (db - da) * s
                        new.append((point(tuple(np.round(d[:3], 7)), d), d, fa + (fb - fa) * s))
                poly = new
            ids = [k for k, _d, _f in poly]
            for j in range(1, len(ids) - 1):
                if len({ids[0], ids[j], ids[j + 1]}) == 3:
                    pieces[l][1].append([ids[0], ids[j], ids[j + 1]])
    full = np.vstack([data] + ([np.array(extra)] if extra else []))
    out = {}
    for i, (_x, tris) in pieces.items():
        tris = np.array(tris, np.int64).reshape(-1, 3)
        used, inv = np.unique(tris, return_inverse=True)
        out[i] = (full[used, :3], inv.reshape(-1, 3), full[used, 3:])
    return out


def write(name, P, T, N, shade):
    """One mesh object with its own plain material, the detailed sculpt's normals, and shade as vertex colour."""
    ob = C.new_object(name, P, T)
    me = ob.data
    N = N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    me.normals_split_custom_set_from_vertices(C.to_bl(N).tolist())
    col = me.color_attributes.new('shade', 'FLOAT_COLOR', 'POINT')
    col.data.foreach_set('color', np.column_stack([shade, shade, shade, np.ones(len(P))]).astype(np.float32).ravel())
    me.color_attributes.active_color = col
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (0.5, 0.5, 0.5, 1)
    bsdf.inputs['Roughness'].default_value = 0.6
    me.materials.append(mat)
    return ob


def finish(triangles):
    """Sculpt, thin, cut, shade, mirror. Returns the spec entries."""
    entries = C.read('muscles')['muscles']
    P, T, groove, skin = C.sculpt()
    skin.N2 = C.soft_normals(P, T)
    F = territories(P, T, skin.border, skin, entries)
    hand = C.subdivide(skin.P, skin.T, C.load()[2])[2]
    p, t = thin(P, T, (P[:, 1] > 1.61) | (P[:, 1] < 0.09) | (hand < 0.16), triangles // 2, triangles // 10)
    N = C.normals(P, T)
    n, f, g = sample(P, T, p, N, F, groove)
    n[p[:, 0] == 0, 0] = 0
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    sky = C.relax(open_sky(p, n, t), C.edges(t), 1)
    shade = np.clip(0.25 + 0.85 * sky, 0, 1) * (1 - 0.45 * np.clip(g, 0, 1))
    pieces = split(p, t, f, np.column_stack([n, shade]))
    flip = [-1, 1, 1]
    for i, e in enumerate(entries):
        q, s, a = pieces[i]
        if not len(s):
            raise RuntimeError(f"{e['name']} owns no skin")
        if e['name'] == 'skin' or e.get('center'):
            Q, S = C.mirrored(q, s)
            off = q[:, 0] != 0
            n2, shade2 = np.vstack([a[:, :3], a[off, :3] * flip]), np.r_[a[:, 3], a[off, 3]]
            if e['name'] == 'skin':
                ev, et = C.eyeballs()
                S = np.vstack([S, et + len(Q)])
                Q = np.vstack([Q, ev])
                n2 = np.vstack([n2, C.normals(ev, et)])
                shade2 = np.r_[shade2, np.full(len(ev), 0.8)]
            write('body' if e['name'] == 'skin' else e['name'], Q, S, n2, shade2)
        else:
            write(e['name'] + '_L', q, s, a[:, :3], a[:, 3])
            write(e['name'] + '_R', q * flip, s[:, ::-1], a[:, :3] * flip, a[:, 3])
    anchor(entries)
    return entries


def anchor(entries):
    """A 0.2 mm speck that tells the app which side to open on.

    The app opens from behind when the lit muscles lie behind the middle of the whole model's bounding box. Toes and
    hands pull that middle forward, which would open shoulders, arms and legs from behind. The speck stretches the
    box backward so its middle falls between the back muscles and the next group forward."""
    z = {}
    for ob in bpy.data.objects:
        if ob.type == 'MESH':
            v = np.zeros(len(ob.data.vertices) * 3)
            ob.data.vertices.foreach_get('co', v)
            z[ob.name] = (-v[1::3].max(), -v[1::3].min())
    front = max(b for _a, b in z.values())
    mids = {}
    for group in {e['group'] for e in entries if 'group' in e}:
        spans = [z[n] for e in entries if e.get('group') == group for n in (e['name'], e['name'] + '_L') if n in z]
        mids[group] = (min(a for a, _b in spans) + max(b for _a, b in spans)) / 2
    nearest = min(m for g, m in mids.items() if g != 'Back')
    if mids['Back'] >= nearest:
        raise RuntimeError(f'the back muscles do not sit behind every other group: {mids}')
    back = mids['Back'] + nearest - front  # so that (back + front) / 2 is midway between the two
    if back > min(a for a, _b in z.values()):
        print('  WARN the body already reaches further back than the speck: check "opens on" in verify_glb.mjs')
    write('view_anchor', np.array([[0, 0.9, back], [0.0002, 0.9, back], [0, 0.9002, back]]), np.array([[0, 1, 2]]), np.array([[0, 0, -1.0]] * 3), np.ones(3))
