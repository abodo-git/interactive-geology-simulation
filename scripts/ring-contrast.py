# تباين حلقة الاختيار على الصورة نفسها: هل تُرى الحلقة على ما تمرّ عليه؟
#
# الحلقة ليست نصًّا، فبوّابة التباين لا تعرفها. تُقاس هنا من البكسل: لكل زاوية،
# يُؤخذ لون الحلقة الفاتحة ولون حدّها الغامق، ويُقارَن كلٌّ منهما بلون الخلفية
# خارج الحلقة بقليل. حلقة بلونين تُقرأ إن تفوّق أحد اللونين على الخلفية، فالحكم
# على الأعلى تباينًا — وهذا هو الشرط نفسه الذي يجعل حلقة على أرض فاتحة مقروءة.
#
# الاستخدام: ring-contrast.py shot.png marker.json
#   marker.json: {mk:{x,y,w,h}, cx, cy, dsf}  (x,y نسبةً إلى القماش، cx,cy موضعه في الصفحة)
#   RING_PLANT=1 يجعل لون الحلقة هو لون الخلفية — إثبات سالب: يجب أن تُفشل البوّابة.
import json
import math
import os
import sys

from PIL import Image

FLOOR = 3.0  # WCAG 1.4.11 لمكوّنات الواجهة والرسوم التي يُفهم بها المحتوى


def lin(c):
    c = c / 255.0
    return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4


def lum(rgb):
    r, g, b = (lin(v) for v in rgb[:3])
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def ratio(a, b):
    la, lb = lum(a), lum(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


shot, meta = sys.argv[1], sys.argv[2]
m = json.load(open(meta))
mk, dsf = m["mk"], m["dsf"]
im = Image.open(shot).convert("RGB")
px = im.load()
cx = (m["cx"] + mk["x"]) * dsf
cy = (m["cy"] + mk["y"]) * dsf
scale = mk["w"] * dsf / 256.0  # البكسل لكل وحدة نسيج
core_r = 96 * scale            # نصف قطر الحلقة الفاتحة
dark_r = (96 + 12) * scale     # حدّها الغامق
bg_r = (96 + 26) * scale       # خارج التوهج
plant = os.environ.get("RING_PLANT") == "1"


def sample(rr, ang):
    x = int(round(cx + rr * math.cos(ang)))
    y = int(round(cy + rr * math.sin(ang)))
    if 0 <= x < im.size[0] and 0 <= y < im.size[1]:
        return px[x, y]
    return None


rows = []
for k in range(0, 360, 4):
    a = math.radians(k)
    bg = sample(bg_r, a)
    if bg is None:
        continue
    # الحلقة قد تزحف بكسلًا مع الدوران؛ يُؤخذ أسطع ما في نطاق ضيّق حول نصف القطر.
    best = None
    for d in (-2, -1, 0, 1, 2):
        p = sample(core_r + d, a)
        if p is None:
            continue
        v = ratio(p, bg)
        if best is None or v > best[0]:
            best = (v, p)
    dark = None
    for d in (-3, -2, 2, 3):
        p = sample(dark_r + d, a)
        if p is None:
            continue
        v = ratio(p, bg)
        if dark is None or v > dark[0]:
            dark = (v, p)
    if best is None or dark is None:
        continue
    tone = max(best, dark)
    if plant:
        tone = (ratio(bg, bg), bg)
    rows.append({"deg": k, "ratio": round(tone[0], 2), "ring": list(tone[1]), "bg": list(bg)})

if not rows:
    print(json.dumps({"error": "لا زوايا مقيسة — الحلقة خارج الصورة أو الصورة ناقصة"}))
    sys.exit(0)

rows.sort(key=lambda r: r["ratio"])
n = len(rows)
below = [r for r in rows if r["ratio"] < FLOOR]
print(json.dumps({
    "n": n,
    "floor": FLOOR,
    "min": rows[0]["ratio"],
    "median": rows[n // 2]["ratio"],
    "max": rows[-1]["ratio"],
    "below": len(below),
    "worst": rows[:4],
    "radius": round(core_r, 1),
    "stroke": round((dark_r - core_r), 1),
}, ensure_ascii=False))
