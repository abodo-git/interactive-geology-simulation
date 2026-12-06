# -*- coding: utf-8 -*-
# حبر التسمية: هل تُقصّ الحبّة عند محيط الكرة؟
#
# التسمية sprite معلَّقة على سطح كرة. جزؤها الداخلي — نحو مركز القرص — يقع خلف
# السطح نفسه قرب الحدّ، فيُقصّ عند محيط الكرة لا عند حدّ القماش، ويمرّ القصّ في
# منتصف الكلمة العربية: «صفيحة المحيط الهادئ» قُرئت «يحة المحيط الهادئ».
#
# لماذا لا يُقاس بفرق إطارين: التقاط إطار يستغرق ثوانيَ والكرة تتحرّك بكسلاً
# بينهما، ففرق الإطارين يقيس الدوران لا القصّ. أوّل قياس كذلك أعطى انقسامًا
# نظيفًا (ثلاث تسميات 40–51% وثلاث 88–104%) كان هو نفسه عطل الأداة.
#
# ما يُقاس: حدّ الحبّة البرتقالي محيط مغلق، ولونه لا يوجد في المشهد إلا في
# التسميات وأسهم الاتجاه. تُقاس تغطيته على أضلاعه الأربعة، بعيدًا عن الزوايا
# الدائرية (إزاحة 15% من كل طرف) وعمّن يتجاوز نصف قطر الزاوية. ضلع بلا حدّ =
# حبّة مقصوصة، والقصّ يمحو ضلعًا كاملًا أو نصفه، لا بكسلًا.
#
# شاهدان في كل تشغيل: حبّة سليمة تُقرأ 100%، ونفسها بمحو 40% من يسارها تُقرأ
# منخفضة. أداة لا ترى القصّ لا تشهد على سلامة شيء.
#
# الاستخدام: label-ink.py shot.png meta.json
#   meta.json: {cx,cy,dsf,cw,ch,labels:[{name,x,y,w,h,visible}]}
#   (x,y مركز التسمية وw×h صندوقها، نسبةً إلى القماش بالبكسل CSS)
#   LABELS_INK_PLANT=1 يمحو 40% من يسار كل حبّة — إثبات سالب: يجب أن تُفشل البوّابة.
import json
import os
import sys

from PIL import Image

FLOOR = 0.90   # أدنى تغطية مقبولة لضلع؛ القصّ يمحو نصف ضلع أو كلّه
TOL = 8        # نصف نافذة البحث حول الحدّ: يستوعب خطأ نسبة الصندوق إلى النسيج
INSET = 0.15   # إزاحة عن طرفَي كل ضلع: الزوايا الدائرية ليست حدًّا مستقيمًا


def edges(px, W, H, X, Y, bw, bh, band=None):
    def has(x, y):
        xi, yi = int(round(x)), int(round(y))
        for dy in range(-TOL, TOL + 1):
            yy = yi + dy
            if yy < 0 or yy >= H:
                continue
            for dx in range(-TOL, TOL + 1):
                xx = xi + dx
                if xx < 0 or xx >= W or (band and band[0] <= xx <= band[1]):
                    continue
                if orange(px[xx, yy]):
                    return True
        return False

    lx, ty = X - bw / 2, Y - bh / 2
    h0, h1 = 86 + 340 * INSET, 86 + 340 * (1 - INSET)
    v0, v1 = 48 + 32 * INSET, 48 + 32 * (1 - INSET)
    segs = {
        "top": [(lx + (h0 + (h1 - h0) * i / 59) / 512 * bw, ty + 26 / 128 * bh) for i in range(60)],
        "bottom": [(lx + (h0 + (h1 - h0) * i / 59) / 512 * bw, ty + 102 / 128 * bh) for i in range(60)],
        "left": [(lx + 64 / 512 * bw, ty + (v0 + (v1 - v0) * i / 15) / 128 * bh) for i in range(16)],
        "right": [(lx + 448 / 512 * bw, ty + (v0 + (v1 - v0) * i / 15) / 128 * bh) for i in range(16)],
    }
    return {k: round(sum(1 for x, y in pts if has(x, y)) / len(pts), 3) for k, pts in segs.items()}


def orange(p):
    r, g, b = p[0], p[1], p[2]
    return r >= 80 and (r - b) >= 40 and (r - g) >= 18


def main():
    shot, meta_path = sys.argv[1], sys.argv[2]
    meta = json.load(open(meta_path, encoding="utf-8"))
    img = Image.open(shot).convert("RGB")
    px = img.load()
    W, H = img.size
    dsf = float(meta["dsf"])
    plant = os.environ.get("LABELS_INK_PLANT") == "1"

    def box_of(l):
        X = (meta["cx"] + l["x"]) * dsf
        Y = (meta["cy"] + l["y"]) * dsf
        return X, Y, l["w"] * dsf, l["h"] * dsf

    labels = []
    for l in meta["labels"]:
        if not l.get("visible"):
            continue
        X, Y, bw, bh = box_of(l)
        band = (X - bw / 2 - 2, X - bw / 2 + bw * 0.40) if plant else None
        e = edges(px, W, H, X, Y, bw, bh, band)
        labels.append({"name": l["name"], "edges": e, "worst": min(e.values())})

    if not labels:
        print(json.dumps({"error": "لا تسمية مرسومة — لا حبر يُقاس"}, ensure_ascii=False))
        return

    # الشاهدان يُقاسان على أفضل تسمية في هذه الصورة (سليمة بالضرورة إن وُجدت)
    best = max(labels, key=lambda l: l["worst"])
    src = next(l for l in meta["labels"] if l["name"] == best["name"])
    X, Y, bw, bh = box_of(src)
    occ = edges(px, W, H, X, Y, bw, bh, (X - bw / 2 - 2, X - bw / 2 + bw * 0.40))

    print(json.dumps({
        "labels": labels,
        "controls": {"clear_name": best["name"], "clear": best["worst"], "occluded": min(occ.values())},
        "floor": FLOOR,
    }, ensure_ascii=False))


main()
