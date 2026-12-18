"""Fast look at the sculpt, before it is thinned and cut into muscles. Normally run through compare.py.

  blender -b --factory-startup -P scripts/blender/preview.py -- OUT.png VIEW U0 U1 Y0 Y1 PX [OUT2.png VIEW2 ...]
"""
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402

import common as C  # noqa: E402

a = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
P, T, groove, skin = C.sculpt()
ob = C.new_object('body', *C.mirrored(P, T))
eyes = C.new_object('eyes', *C.eyeballs())
ob.color = eyes.color = (0.85, 0.85, 0.85, 1)
for i in range(0, len(a), 7):
    C.render(a[i], float(a[i + 1]), tuple(float(v) for v in a[i + 2:i + 6]), int(a[i + 6]))
