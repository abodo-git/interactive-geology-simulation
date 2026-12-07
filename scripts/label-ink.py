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
# ما يُقاس: حدّ الحبّة محيط مغلق. يُوجد بالموضع: بكسل عند المسار يختلف عن الأرض
# خارجه وعن التعبئة داخله. اللون لا يقرّر شيئًا؛ حبّة بحدّ أزرق تُقرأ كالبرتقالية. تُقاس تغطيته على أضلاعه الأربعة، بعيدًا عن الزوايا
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

from PIL import Image, ImageChops

FLOOR = 0.90   # أدنى تغطية مقبولة لضلع؛ القصّ يمحو نصف ضلع أو كلّه
TOL = 8        # نصف نافذة البحث حول الحدّ: يستوعب خطأ نسبة الصندوق إلى النسيج
SIL_FLOOR = 3.0   # WCAG 1.4.11 للمكوّنات غير النصية: تحت المئين العاشر لا الوسيط
TEXT_FLOOR = 4.5  # WCAG 1.4.3 للنص العادي
INSET = 0.15
PROBE = 10      # كم بكسلًا خارج المسار تُقرأ الأرض، وكم داخله تُقرأ التعبئة
STEP = 0.03     # 8/255: أدنى فرق إضاءة يُعدّ خطًّا مرسومًا على الجانبين
SIL_PLANT = os.environ.get("LABELS_SIL_PLANT") == "1"   # إزاحة عن طرفَي كل ضلع: الزوايا الدائرية ليست حدًّا مستقيمًا


def edges(px, W, H, X, Y, bw, bh, band=None, pill=None):
    # الحكم بالموضع لا باللون: عيّنة تقع على مسار الحدّ المرسوم تُعدّ حدًّا إذا وُجد
    # عندها بكسل يختلف عن الأرض خارجه وعن التعبئة داخله. شرط «برتقالي» كان يجعل
    # البوّابة عمياء عن أيّ حدّ بلون آخر، وعميًا عن حبّة بلا حدّ في الوقت نفسه.
    def at(x, y):
        xi, yi = int(round(x)), int(round(y))
        return px[xi, yi] if 0 <= xi < W and 0 <= yi < H else None

    def drawn(x, y, dx, dy):
        if band and band[0] <= x <= band[1]:
            return None
        out = at(x + dx * PROBE, y + dy * PROBE)
        inn = at(x - dx * PROBE, y - dy * PROBE)
        if out is None or inn is None:
            return None
        best = None
        for o in range(-TOL, TOL + 1):
            for t in (-1, 0, 1):
                p = at(x + dx * o - dy * t, y + dy * o + dx * t)
                if p is None:
                    continue
                a, b = abs(lum(p) - lum(out)), abs(lum(p) - lum(inn))
                if a >= STEP and b >= STEP:
                    v = a + b
                    if best is None or v > best[0]:
                        best = (v, p)
        return best

    lx, ty = X - bw / 2, Y - bh / 2
    # الحدّ المرسوم يُقرأ من هندسة الحبّة نفسها (pill) لا من 64/448 ثابتة: الحبّة
    # صارت بعرض نصّها، فثبات الرقم كان يقيس على حرف.
    pu0, pu1 = (pill["u0"], pill["u1"]) if pill else (64.0, 448.0)
    pv0, pv1 = (pill["v0"], pill["v1"]) if pill else (26.0, 102.0)
    h0, h1 = (pu0 + 22) + (pu1 - pu0 - 44) * INSET, (pu0 + 22) + (pu1 - pu0 - 44) * (1 - INSET)
    v0, v1 = (pv0 + 22) + (pv1 - pv0 - 44) * INSET, (pv0 + 22) + (pv1 - pv0 - 44) * (1 - INSET)
    segs = {
        "top": [((lx + (h0 + (h1 - h0) * i / 59) / 512 * bw, ty + pv0 / 128 * bh), 0, -1) for i in range(60)],
        "bottom": [((lx + (h0 + (h1 - h0) * i / 59) / 512 * bw, ty + pv1 / 128 * bh), 0, 1) for i in range(60)],
        "left": [((lx + pu0 / 512 * bw, ty + (v0 + (v1 - v0) * i / 15) / 128 * bh), -1, 0) for i in range(16)],
        "right": [((lx + pu1 / 512 * bw, ty + (v0 + (v1 - v0) * i / 15) / 128 * bh), 1, 0) for i in range(16)],
    }
    out = {}
    for k, pts in segs.items():
        seen = 0
        for (x, y), dx, dy in pts:
            if drawn(x, y, dx, dy) is not None:
                seen += 1
        out[k] = round(seen / len(pts), 3)
    return out


def lum(p):
    def c(v):
        v /= 255.0
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    return 0.2126 * c(p[0]) + 0.7152 * c(p[1]) + 0.0722 * c(p[2])


def ratio(a, b):
    la, lb = lum(a), lum(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


# عدد عيّنات كل ضلع: 60 على الأضلاع الأربعة بالتساوي. المئين العاشر على 16 عيّنة هو ثاني أصغرها وعلى 60 هو السادس،
# فمقارنتهما بأخذ الأدنى بين الأضلاع تقارن مقدّرين مختلفين.
# ضلع فوق سطح مُنقَّش يتذبذب، والعيّنة الواحدة قد تكون الداكنة
# الوحيدة. يُطبع الوسيط والمئين الأدنى، والحدّ يقع تحت المئين لا تحت الوسيط.
def silhouette(px, W, H, X, Y, bw, bh, trace=None, pill=None):
    """تباين حافّة الحبّة مع الخلفية خارجها: أقصى نسبة بين (الغلاف، الحدّ الملوّن) والخلفية."""
    sx, sy = bw / 512, bh / 128
    lx, ty = X - bw / 2, Y - bh / 2
    # الحدّ المرسوم يُقرأ من هندسة الحبّة نفسها (pill) لا من 64/448 ثابتة: الحبّة
    # صارت بعرض نصّها، فثبات الرقم كان يقيس على حرف.
    pu0, pu1 = (pill["u0"], pill["u1"]) if pill else (64.0, 448.0)
    pv0, pv1 = (pill["v0"], pill["v1"]) if pill else (26.0, 102.0)
    h0, h1 = (pu0 + 22) + (pu1 - pu0 - 44) * INSET, (pu0 + 22) + (pu1 - pu0 - 44) * (1 - INSET)
    v0, v1 = (pv0 + 22) + (pv1 - pv0 - 44) * INSET, (pv0 + 22) + (pv1 - pv0 - 44) * (1 - INSET)
    def at(u, v):
        x, y = int(round(lx + u * sx)), int(round(ty + v * sy))
        return px[x, y] if 0 <= x < W and 0 <= y < H else None
    # عيّنة لكل وحدة نسيج على أطول ضلع، والعدد نفسه على الأضلاع الأربعة حتى يبقى
    # المئين العاشر مقدّرًا واحدًا على كلّها. على 60 عيّنة كان المئين العاشر السابعَ
    # من ستّين: عيّنة واحدة تتحرّك فيتحرّك الرقم كلّه. تشغيلان على البناء نفسه
    # أعطيا 3.22 ثم 2.81 على الحافة نفسها، والوسيط تحرّك في الاتجاه المعاكس.
    # LABELS_SAMPLES يثبّت العدد: يُستعمل لإعادة قراءة الإطار نفسه بالمقدّر القديم
    # (60 عيّنة) وطباعة الفرق، فلا يُغيَّر الحدّ بلا رقم يبيّن ما غيّره تغيير المقدّر.
    N = int(os.environ.get("LABELS_SAMPLES", "0")) or max(60, int(round(max(h1 - h0, v1 - v0))) + 1)
    sides = {
        "top": [((h0 + (h1 - h0) * i / (N - 1)), pv0, 0, -1) for i in range(N)],
        "bottom": [((h0 + (h1 - h0) * i / (N - 1)), pv1, 0, 1) for i in range(N)],
        "left": [(pu0, (v0 + (v1 - v0) * i / (N - 1)), -1, 0) for i in range(N)],
        "right": [(pu1, (v0 + (v1 - v0) * i / (N - 1)), 1, 0) for i in range(N)],
    }
    def text_ink(p):
        # حبر النصّ: قنوات ≥190 وفرق بين أعلاها وأدناها ≤25 (أبيض الحبّة وضبابه).
        return min(p[:3]) >= 190 and (max(p[:3]) - min(p[:3])) <= 25
    counts = {"border": 0, "suspicious": 0}
    out, allv = {}, []
    for k, pts in sides.items():
        vals = []
        for u, v, dx, dy in pts:
            # الحدّ خطّ بسُمك بكسلين: عيّنة واحدة عند مركزه الاسمي تقع أحيانًا على حافته
            # المصقولة الخافتة، فتُقرأ أدنى مما يراه الناظر. نأخذ أسطع بكسل عبره (±3 وحدات).
            bg = at(u + dx * 12, v + dy * 12)
            casing = at(u + dx * 5, v + dy * 5)
            ring = [at(u + dx * o, v + dy * o) for o in (-3, -2, -1, 0, 1, 2, 3)]
            ring = [r for r in ring if r is not None]
            if SIL_PLANT:
                ring = [at(u - dx * 30, v - dy * 30)]  # الإثبات السالب: الحافّة تُقاس على التعبئة الداكنة
                casing = ring[0]
            if not ring or casing is None or bg is None:
                continue
            br = max(ring, key=lambda r: ratio(r, bg))
            # التصنيف بالموقع: كل عيّنة تقع على مسار الحدّ المرسوم. اللون فحص سلامة
            # فقط: زوج متقارب الإضاءة ومتعادل اللون يُعدّ «مشتبهًا» ويُطبع، ولا يُحذف.
            if abs(lum(br) - lum(bg)) < 0.05 and text_ink(br) and text_ink(bg):
                counts["suspicious"] += 1
            counts["border"] += 1
            best = max(ratio(br, bg), ratio(casing, bg))
            vals.append(best)
            if trace is not None:
                trace.append([round(best, 2), k, [dx, dy], list(br), list(bg)])
        if not vals:
            # ضلع بلا عيّنة حدّ واحدة (كلّها نصّ أو غير صالحة): لا رقم له. يُعاد None
            # مع العدّادات، لأن الانهيار ليس قياسًا — والغياب يُحكم عليه في البوّابة.
            return None, counts
        vals.sort()
        # n وunder يُطبعان مع الرقم: إخفاق على حافة نصفها داكن غير إخفاق على بكسل واحد
        out[k] = {
            "median": round(vals[len(vals) // 2], 2),
            "p10": round(vals[int(len(vals) * 0.1)], 2),
            "n": len(vals),
            "under": sum(1 for v in vals if v < SIL_FLOOR),
        }
        allv += vals
    return out, counts


def fill_vs_ground(px, W, H, X, Y, bw, bh, pill):
    """تعبئة الحبّة مقابل الأرض خلفها: الجسم هو ما يفصل التسمية عن المحيط، لا الحدّ."""
    sx, sy = bw / 512, bh / 128
    lx, ty = X - bw / 2, Y - bh / 2
    pu0, pu1 = (pill["u0"], pill["u1"]) if pill else (64.0, 448.0)
    pv0, pv1 = (pill["v0"], pill["v1"]) if pill else (26.0, 102.0)
    def at(u, v):
        x, y = int(round(lx + u * sx)), int(round(ty + v * sy))
        return px[x, y] if 0 <= x < W and 0 <= y < H else None
    N = 60
    sides = {
        "top": [((pu0 + 22) + (pu1 - pu0 - 44) * i / (N - 1), pv0, 0, -1) for i in range(N)],
        "bottom": [((pu0 + 22) + (pu1 - pu0 - 44) * i / (N - 1), pv1, 0, 1) for i in range(N)],
        "left": [(pu0, (pv0 + 22) + (pv1 - pv0 - 44) * i / (N - 1), -1, 0) for i in range(N)],
        "right": [(pu1, (pv0 + 22) + (pv1 - pv0 - 44) * i / (N - 1), 1, 0) for i in range(N)],
    }
    vals, worst = [], None
    for k, pts in sides.items():
        for u, v, dx, dy in pts:
            f = at(u - dx * 8, v - dy * 8)
            g = at(u + dx * 12, v + dy * 12)
            if f is None or g is None:
                continue
            r = ratio(f, g)
            vals.append(r)
            if worst is None or r < worst[0]:
                worst = [round(r, 2), k, list(f), list(g)]
    if not vals:
        return None
    vals.sort()
    return {"p10": round(vals[int(len(vals) * 0.1)], 2), "median": round(vals[len(vals) // 2], 2),
            "n": len(vals), "under": sum(1 for v in vals if v < SIL_FLOOR), "worst": worst}


def text_extent(px, W, H, X, Y, bw, bh, pill):
    """مدى حبر النصّ مقابل مدى الحبّة: النصّ يجب أن يجلس داخل حدّه، لا فوقه."""
    sx, sy = bw / 512, bh / 128
    lx, ty = X - bw / 2, Y - bh / 2
    pu0, pu1 = pill["u0"], pill["u1"]
    pv0, pv1 = pill["v0"], pill["v1"]
    xs = []
    for v in range(int(pv0 + 8), int(pv1 - 8) + 1, 2):
        for u in range(int(pu0 - 30), int(pu1 + 30) + 1, 1):
            x, y = int(round(lx + u * sx)), int(round(ty + v * sy))
            if not (0 <= x < W and 0 <= y < H):
                continue
            c = px[x, y]
            if min(c[:3]) >= 190 and (max(c[:3]) - min(c[:3])) <= 25:
                xs.append(u)
    if not xs:
        return None
    # شريط الحدّ يُستثنى بالموضع لا باللون: غلاف داكن تحت حدّ فاتح يخلق عند حدودهما
    # بكسلات ضبابية متعادلة الإضاءة، فيقرأها مصنّف حبر النصّ نصًّا ويزعم أنّ النصّ خرج
    # من الحبّة. الشريط هنا نصف الغلاف (5) + الحدّ (1.5) + الضباب (1.5).
    # القصّ الحقيقي الذي كُشف سابقًا (نصّ أوسع من الحبّة بنحو 20 بكسل) يقع خارج هذا
    # الشريط، فيبقى مكشوفًا؛ والإثبات السالب في label-ink-plant.py يثبته.
    BAND = 8.0
    inner = [u for u in xs if not (pu0 - BAND <= u <= pu0 + BAND or pu1 - BAND <= u <= pu1 + BAND)]
    if not inner:
        return None
    return {"ink0": round(min(inner), 1), "ink1": round(max(inner), 1), "pill0": round(pu0, 1), "pill1": round(pu1, 1),
            "over": round(max(0.0, (pu0 - BAND) - min(inner), max(inner) - (pu1 + BAND)), 1)}


def text_vs_fill(px, W, H, X, Y, bw, bh):
    sx, sy = bw / 512, bh / 128
    lx, ty = X - bw / 2, Y - bh / 2
    fills, texts = [], []
    for i in range(40):
        u = 120 + 280 * i / 39
        x, y = int(round(lx + u * sx)), int(round(ty + 33 * sy))
        if 0 <= x < W and 0 <= y < H:
            fills.append(px[x, y])
    for yy in range(int(round(ty + 48 * sy)), int(round(ty + 84 * sy)) + 1):
        for xx in range(int(round(lx + 90 * sx)), int(round(lx + 420 * sx)) + 1):
            if 0 <= xx < W and 0 <= yy < H:
                texts.append(px[xx, yy])
    if not fills or not texts:
        return None
    fills.sort(key=lum)
    fill = fills[len(fills) // 2]
    txt = max(texts, key=lum)
    return round(ratio(txt, fill), 2)


def orange(p):
    r, g, b = p[0], p[1], p[2]
    return r >= 80 and (r - b) >= 40 and (r - g) >= 18


def main():
    shot, meta_path = sys.argv[1], sys.argv[2]
    prev_shot = sys.argv[3] if len(sys.argv) > 3 else None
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
        e = edges(px, W, H, X, Y, bw, bh, band, l.get("pill"))
        rec = {"name": l["name"], "edges": e, "worst": min(e.values()), "pill": l.get("pill")}
        if not plant:
            tr = []
            sil, counts = silhouette(px, W, H, X, Y, bw, bh, tr, l.get("pill"))
            rec["sil_counts"] = counts
            rec["silhouette"] = sil
            # أسوأ أربع عيّنات بالبكسل نفسه: النسبة والضلع والاتجاه ولون الحافّة ولون الخلفية.
            # بلا هذا، رقم 1.06 لا يقول هل قُرئ على حدّ الحبّة أم على شيء آخر قريب منه.
            rec["sil_low"] = sorted(tr)[:4] if tr else []
            rec["sil_p10_min"] = min(v["p10"] for v in sil.values()) if sil else None
            rec["sil_median_min"] = min(v["median"] for v in sil.values()) if sil else None
            rec["text_vs_fill"] = text_vs_fill(px, W, H, X, Y, bw, bh)
            rec["fill_ground"] = fill_vs_ground(px, W, H, X, Y, bw, bh, l.get("pill"))
            if l.get("pill"):
                rec["text_extent"] = text_extent(px, W, H, X, Y, bw, bh, l["pill"])
        labels.append(rec)

    if not labels:
        print(json.dumps({"error": "لا تسمية مرسومة — لا حبر يُقاس"}, ensure_ascii=False))
        return

    # الشاهدان يُقاسان على أفضل تسمية في هذه الصورة (سليمة بالضرورة إن وُجدت)
    best = max(labels, key=lambda l: l["worst"])
    src = next(l for l in meta["labels"] if l["name"] == best["name"])
    X, Y, bw, bh = box_of(src)
    occ = edges(px, W, H, X, Y, bw, bh, (X - bw / 2 - 2, X - bw / 2 + bw * 0.40), src.get("pill"))

    # فرق الالتقاطين: إن اختلف البكسل بين التقاطين على الصفحة نفسها، فالمقدّر يقيس
    # ضجيجَ الرَستَر لا التباين — يُطبع العدد ومكانه قبل أن يُحكم على البناء.
    diff = None
    if prev_shot:
        try:
            prev = Image.open(prev_shot).convert("RGB")
        except Exception:
            prev = None
        if prev is not None and prev.size == img.size:
            d = ImageChops.difference(img, prev)
            mx = max(c[1] for c in d.getextrema())
            mask = d.convert("L").point(lambda v: 255 if v else 0)
            inside = {}
            for l in meta["labels"]:
                X, Y, bw, bh = box_of(l)
                box = (max(0, int(X - bw / 2)), max(0, int(Y - bh / 2)), min(W, int(X + bw / 2)), min(H, int(Y + bh / 2)))
                if box[2] > box[0] and box[3] > box[1]:
                    c = mask.crop(box).histogram()[255]
                    if c:
                        inside[l["name"]] = c
            diff = {"changed": mask.histogram()[255], "total": W * H, "max": mx, "in_labels": inside}

    print(json.dumps({
        "labels": labels,
        "controls": {"clear_name": best["name"], "clear": best["worst"], "occluded": min(occ.values())},
        "floor": FLOOR,
        "sil_floor": SIL_FLOOR,
        "text_floor": TEXT_FLOOR,
        "capture_diff": diff,
    }, ensure_ascii=False))


main()
