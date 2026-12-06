# عدد البكسلات التي يزيد أقصى فرق قناة فيها عن السماحية (الافتراضي 0). يُستعمل لسؤال واحد: هل تغيّر شيء على
# الشاشة بينما الإصبع على القماش؟ لا يحكم على جمال ولا على صحة، فقط على الحركة.
import json
import sys
from PIL import Image, ImageChops

a, b = sys.argv[1], sys.argv[2]
tol = int(sys.argv[3]) if len(sys.argv) > 3 else 0
crop = [int(v) for v in sys.argv[4].split(",")] if len(sys.argv) > 4 and sys.argv[4] else None
ia = Image.open(a).convert("RGB")
ib = Image.open(b).convert("RGB")
if ia.size != ib.size:
    print('{"diff": -1, "error": "size"}')
    sys.exit(0)
d = ImageChops.difference(ia, ib)
if crop: d = d.crop((crop[0], crop[1], crop[0] + crop[2], crop[1] + crop[3]))
r, g, bl = d.split()
m = ImageChops.lighter(ImageChops.lighter(r, g), bl)  # أقصى فرق قناة لكل بكسل
h = m.histogram()
px = sum(h[tol + 1:])
out = {"diff": px, "w": ia.size[0], "h": ia.size[1]}
# الاتجاه: أفضل إزاحة أفقية تُطابق بين اللقطتين. دوران الكرة يمينًا يزيح
# المشهد في اتجاه، ويسارًا في عكسه — وهذا ما يفصل الإصبع عن ضجيج التصيير.
if len(sys.argv) > 5 and sys.argv[5] == "shift":
    ga = ia.crop(crop).convert("L") if crop else ia.convert("L")
    gb = ib.crop(crop).convert("L") if crop else ib.convert("L")
    w, h = ga.size
    best, bestv = 0, None
    for sh in range(-48, 49, 2):
        if sh == 0:
            ov = (0, 0, w, h)
            va, vb = ga, gb
        elif sh > 0:
            ov = (0, 0, w - sh, h)
            va, vb = ga.crop((sh, 0, w, h)), gb.crop((0, 0, w - sh, h))
        else:
            ov = (0, 0, w + sh, h)
            va, vb = ga.crop((0, 0, w + sh, h)), gb.crop((-sh, 0, w, h))
        d2 = ImageChops.difference(va, vb)
        v = sum(d2.convert("L").histogram()[1:])
        if bestv is None or v < bestv:
            best, bestv = sh, v
    out["shift"] = best
print(json.dumps(out))
