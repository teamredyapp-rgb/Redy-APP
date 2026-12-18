"""Extracts the realistic male body from Blender Studio's Human Base Meshes bundle (CC0)
into assets/body_male.npz, the body every muscle is cut from.

  blender -b --factory-startup -P scripts/blender/prepare_body.py -- <path to human_base_meshes_bundle.blend>

Only needed once, or when the bundle changes: the .npz is what build.py reads.
The mesh is taken at multires level 2, turned to app space (+X the body's left, +Y up,
+Z facing), scaled to 1.80 m, centred, feet at Y = 0. Only the left half (X >= 0) is kept,
cut exactly on the centre line: the build mirrors it, so the body is perfectly symmetric.
"""

import heapq
import os
import sys

import bmesh
import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
SOURCE = 'GEO-body_male_realistic'
HEIGHT = 1.80
LEVEL = 2

blend = sys.argv[sys.argv.index('--') + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
with bpy.data.libraries.load(blend, link=False) as (src, dst):
    dst.objects = [SOURCE, SOURCE + '.eye.L']
ob, eye = dst.objects
bpy.context.scene.collection.objects.link(ob)
bpy.context.scene.collection.objects.link(eye)
for m in ob.modifiers:
    if m.type == 'MULTIRES':
        m.levels = LEVEL
        m.render_levels = LEVEL
me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))

# Centre on X in Blender space, then cut on the centre plane and keep the +X half
xs = [v.co.x for v in me.vertices]
shift = (min(xs) + max(xs)) / 2
for v in me.vertices:
    v.co.x -= shift
    if abs(v.co.x) < 1.5e-3:
        v.co.x = 0.0  # centre-line vertices sit exactly on the cut
bm = bmesh.new()
bm.from_mesh(me)
bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 0), plane_no=(-1, 0, 0), clear_outer=True, dist=1e-6)
bmesh.ops.triangulate(bm, faces=bm.faces[:])
bm.verts.ensure_lookup_table()
co = np.array([v.co[:] for v in bm.verts], dtype=np.float64)
tris = np.array([[v.index for v in f.verts] for f in bm.faces], dtype=np.int32)
bm.free()

verts = np.column_stack([co[:, 0], co[:, 2], -co[:, 1]])  # Blender (x, y, z) -> app (x, z, -y)
bpy.context.view_layer.update()
e = np.array([(ob.matrix_world.inverted() @ eye.matrix_world @ v.co)[:] for v in eye.data.vertices])
e = np.column_stack([e[:, 0] - shift, e[:, 2], -e[:, 1]])
floor = verts[:, 1].min()
scale = HEIGHT / (verts[:, 1].max() - floor)
verts = (verts - [0, floor, 0]) * scale
e = (e - [0, floor, 0]) * scale
eyeball = np.r_[(e.min(0) + e.max(0)) / 2, (e[:, 1].max() - e[:, 1].min()) / 2]  # centre and radius: the sockets are open
verts[np.abs(verts[:, 0]) < 2e-4, 0] = 0.0

# Distance along the skin from the fingertips: tells the arm from the trunk it hangs beside
near = [[] for _ in verts]
for a, b in {tuple(sorted((int(t[i]), int(t[(i + 1) % 3])))) for t in tris for i in range(3)}:
    w = float(np.linalg.norm(verts[a] - verts[b]))
    near[a].append((b, w))
    near[b].append((a, w))
tip = int(np.argmax(verts[:, 0]))
from_hand = np.full(len(verts), np.inf)
from_hand[tip] = 0
heap = [(0.0, tip)]
while heap:
    d, v = heapq.heappop(heap)
    if d > from_hand[v]:
        continue
    for n, w in near[v]:
        if d + w < from_hand[n]:
            from_hand[n] = d + w
            heapq.heappush(heap, (d + w, n))

out = os.path.join(HERE, 'assets', 'body_male.npz')
os.makedirs(os.path.dirname(out), exist_ok=True)
np.savez_compressed(out, verts=verts.astype(np.float32), tris=tris, eyeball=eyeball.astype(np.float32), from_hand=from_hand.astype(np.float32))
print('WROTE', out, os.path.getsize(out), 'bytes;', len(verts), 'verts', len(tris), 'triangles (left half)')
print('EYE', eyeball.round(4))
print('BOUNDS', verts.min(axis=0).round(4), verts.max(axis=0).round(4), 'on centre line:', int((verts[:, 0] == 0).sum()))
