#!/usr/bin/env python3
"""حبر مقابل خلفية، من الصورة المرسومة نفسها.

لكل صندوق نصّ: الخلفية = اللون الأكثر تكرارًا داخل الصندوق (النصّ يغطي جزءًا
صغيرًا منه)، والحبر = الطرف البعيد عن الخلفية في توزيع الإضاءة. النسبة تُحسب
على البكسل، لا على اللون المعلن.

الاستخدام: contrast-ink.py IMAGE META DSF FLOOR FLOOR_LARGE [DUMP]

DUMP اختياريّ: مسار يُكتب فيه كلّ عقدة بنسبتها وحدّها، لا المخالف منها وحده.
سببه أنّ سؤال «هل يغيّر متصفّحٌ حكمًا؟» لا يُجاب بعدد المخالفين: يُجاب بمن كان
قريبًا من حدّه في أحد المتصفّحين وعبَره في الآخر. ورقمٌ لا يُكتب لا يُقارَن.
"""
import json
import sys

try:
    from PIL import Image
except ImportError:  # pragma: no cover
    sys.exit(
        "✗ بوّابة التباين تحتاج Pillow لتقرأ البكسل: python3 -m pip install pillow\n"
        "  بلا Pillow لا تُقاس الصورة، ولا يُعدّ ذلك نجاحًا."
    )


def lum(px):
    r, g, b = [c / 255 for c in px[:3]]
    f = lambda c: c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)


def ratio(a, b):
    return (max(a, b) + 0.05) / (min(a, b) + 0.05)


def main():
    image, meta_path, dsf, floor, floor_large = sys.argv[1:6]
    dump_path = sys.argv[6] if len(sys.argv) > 6 else None
    dsf = int(dsf)
    floor = float(floor)
    floor_large = float(floor_large)
    im = Image.open(image).convert("RGB")
    meta = json.load(open(meta_path))
    bad = []
    nodes = []
    seen = 0
    lowest = 99.0
    tiny = 0
    for m in meta:
        x, y, w, h = [int(round(v * dsf)) for v in (m["x"], m["y"], m["w"], m["h"])]
        # صندوق أضيق من الحرف نفسه لا يسع حبرًا وخلفية معًا: الشائع فيه هو حدّ
        # الحرف المضاد للتحويل، فتُقرأ نسبة لا تصف شيئًا. قِيس على layers@1440:
        # «كم» في صندوق 5×17 (خطّ 15) أعطى 1.87 — والصندوق لا يحتمل خلفية.
        # تُتخطّى هذه الصناديق ويُطبع عددها، فلا يُخفى تخطٍّ.
        fs_px = float(m.get("fs") or 0) * dsf
        if w < 4 or h < 4 or (fs_px and (w < fs_px * 0.6 or h < fs_px * 0.6)) or x < 0 or y < 0 or x + w > im.width or y + h > im.height:
            tiny += 1
            continue
        px = list(im.crop((x, y, x + w, y + h)).getdata())
        if not px:
            continue
        counts = {}
        for p in px:
            counts[p] = counts.get(p, 0) + 1
        bg = max(counts.items(), key=lambda kv: kv[1])[0]
        ls = sorted(lum(p) for p in px)
        n = len(ls)
        hi = ls[min(n - 1, int(n * 0.99))]
        lo = ls[0]
        lbg = lum(bg)
        ink = hi if abs(hi - lbg) > abs(lo - lbg) else lo
        r = round(ratio(ink, lbg), 2)
        seen += 1
        lowest = min(lowest, r)
        big = m["fs"] >= 24 or (m["fs"] >= 18.66 and m["fw"] >= 700)
        limit = floor_large if big else floor
        nodes.append({"i": len(nodes), "t": m["t"], "fs": m["fs"], "ratio": r, "floor": limit, "big": big})
        if r < limit:
            bad.append({"t": m["t"], "px": m["fs"], "ratio": r, "floor": limit, "color": m["color"]})
    if dump_path:
        with open(dump_path, "w", encoding="utf-8") as fh:
            json.dump({"nodes": nodes}, fh, ensure_ascii=False)
    print(json.dumps({"runs": seen, "min": lowest if seen else None, "bad": bad, "tiny": tiny}, ensure_ascii=False))


if __name__ == "__main__":
    main()
