"""The sculpt beside the target pictures, at the same scale, with a grid in metres.

  python scripts/blender/compare.py OUT.png VIEW U0 U1 Y0 Y1 [--plain]

VIEW is the camera turn in degrees (0 front, 90 the body's left side, 180 back). For 0 and 180 the target is on
the left and the sculpt on the right, cropped to the same box. Grid labels are the [u, y] used in sculpt/*.json.
Needs Pillow in the Python that runs it, and Blender 5.3.
"""
import os
import subprocess
import sys

from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
REFS = os.path.join(HERE, '..', '..', 'design', 'body-refs')
BLENDER = os.environ.get('BLENDER', r'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe')
# picture, column of the body's middle, row of the soles, pixels per metre
TARGET = {0: ('target-front.png', 511, 1007, 985 / 1.8), 180: ('target-back.png', 340, 775, 747 / 1.8)}

args = [a for a in sys.argv[1:] if a != '--plain']
out, view = args[0], float(args[1])
u0, u1, y0, y1 = (float(v) for v in args[2:6])
px = 1000
tmp = os.path.abspath(out) + '.tmp.png'
r = subprocess.run([BLENDER, '-b', '--factory-startup', '--python-exit-code', '1', '-P', os.path.join(HERE, 'preview.py'), '--', tmp, str(view), str(u0), str(u1), str(y0), str(y1), str(px)],
                   capture_output=True, text=True)
if r.returncode != 0 or not os.path.exists(tmp):
    # The render failed: show all of Blender's output, not only the filtered lines
    print(r.stdout + r.stderr)
    sys.exit(1)
for line in (r.stdout + r.stderr).splitlines():
    if any(k in line for k in ('WARN', 'Error', 'File "')):
        print(line)
ours = Image.open(tmp).convert('RGB')
os.remove(tmp)


def grid(im):
    if '--plain' in sys.argv:
        return im
    d = ImageDraw.Draw(im, 'RGBA')
    k = px / (y1 - y0)
    step = 0.05 if y1 - y0 > 0.5 else 0.02
    for axis, lo, hi in ((0, u0, u1), (1, y0, y1)):
        i = int(lo / step) - 1
        while i * step <= hi:
            v = i * step
            i += 1
            if v < lo:
                continue
            p = (v - lo) * k if axis == 0 else (hi - v) * k
            d.line([(p, 0), (p, im.height)] if axis == 0 else [(0, p), (im.width, p)], fill=(220, 30, 30, 70))
            d.text((p + 2, 2) if axis == 0 else (2, p + 1), f'{v:.2f}', fill=(200, 0, 0, 255))
    return im


panes = [grid(ours)]
if view in TARGET:
    name, cx, sole, k = TARGET[view]
    ref = Image.open(os.path.join(REFS, name)).convert('RGB')
    crop = ref.transform(ours.size, Image.AFFINE, ((u1 - u0) * k / ours.width, 0, cx + u0 * k, 0, (y1 - y0) * k / px, sole - y1 * k), Image.BICUBIC)
    panes.insert(0, grid(crop))
sheet = Image.new('RGB', (sum(p.width for p in panes) + 10 * (len(panes) - 1), px), 'white')
x = 0
for p in panes:
    sheet.paste(p, (x, 0))
    x += p.width + 10
sheet.save(out)
print('wrote', out, sheet.size)
