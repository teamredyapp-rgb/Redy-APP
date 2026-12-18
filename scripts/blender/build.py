"""Builds assets/models/body.glb from the sculpt files.

  blender -b --factory-startup -P scripts/blender/build.py -- [options]

  --export PATH     write the GLB (no Draco, transforms applied)
  --render DIR      write pictures of the finished model to DIR
  --look NAME       clay (default), map (every muscle its own tint) or app (dark theme)
  --light a,b --dim a,b   with --look app: mesh names to light
  --triangles N     total triangle budget (default 86000)
"""
import colorsys
import os
import sys

sys.dont_write_bytecode = True  # no __pycache__ folder in the repo
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402

import common as C  # noqa: E402
from finish import finish  # noqa: E402

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
a = {k.lstrip('-'): v for k, v in zip(argv[::2], argv[1::2])}

bpy.ops.wm.read_factory_settings(use_empty=True)
finish(int(a.get('triangles', 86000)))
meshes = sorted((o for o in bpy.data.objects if o.type == 'MESH'), key=lambda o: o.name)
for o in meshes:
    print(f'  {o.name:14} {len(o.data.polygons):6} triangles')
print('TOTAL', len(meshes), 'meshes', sum(len(o.data.polygons) for o in meshes), 'triangles')

if 'render' in a:
    os.makedirs(a['render'], exist_ok=True)
    look, light, dim = a.get('look', 'clay'), a.get('light', '').split(','), a.get('dim', '').split(',')
    for i, o in enumerate(meshes):
        o.color = (0.85, 0.85, 0.85, 1)
        if look == 'map' and o.name != 'body':
            base = o.name.removesuffix('_L').removesuffix('_R')
            o.color = (*colorsys.hsv_to_rgb(sum(map(ord, base)) * 0.37 % 1, 0.6, 0.9), 1)
        if look == 'app':
            o.color = (0.57, 1, 0.05, 1) if o.name in light else (0.26, 0.45, 0.04, 1) if o.name in dim else (0.12, 0.12, 0.12, 1)
    for view in (0, 45, 90, 135, 180):
        C.render(os.path.join(a['render'], f'{look}-{view}.png'), view, (-0.6, 0.6, -0.02, 1.83), 1400, (0, 0, 0) if look == 'app' else (0.93, 0.93, 0.95))

if 'export' in a:
    for o in list(bpy.data.objects):
        if o.type != 'MESH':
            bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.export_scene.gltf(
        filepath=os.path.abspath(a['export']), export_format='GLB', export_yup=True, export_apply=True,
        export_draco_mesh_compression_enable=False, export_texcoords=False, export_normals=True, export_vertex_color='ACTIVE',
        export_materials='EXPORT', export_animations=False, export_cameras=False, export_lights=False,
    )
    print('EXPORTED', a['export'], os.path.getsize(a['export']), 'bytes')
