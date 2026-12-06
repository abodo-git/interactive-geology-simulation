# -*- coding: utf-8 -*-
# إثبات بذاته لمقياس الحدّ في label-ink.py: هل يُوجد حدّ الحبّة بالموضع، لا باللون؟
#
# الصورة تُصنع هنا، فالمقياس يُختبر على ما نعرف جوابه:
#   1) حبّة بحدّ أزرق مخضرّ (لا برتقالي في الصورة أصلًا) على أرض داكنة  ← يجب أن تُقرأ 100%
#   2) حبّة بلا حدّ، تعبئتها بلون الأرض نفسه                              ← يجب أن تُقرأ 0%
#   3) الحبّة الأولى نفسها بحدّ شبه أبيض على أرض فاتحة                    ← يجب أن تُقرأ 100%
# بلا هذا، البوّابة تظلّ برتقاليةَ العين: أخضرُ على أيّ بناء غيّر لون الحدّ.
import json
import os
import subprocess
import sys
import tempfile

from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
TOOL = os.path.join(HERE, "label-ink.py")

CW, CH = 600, 300
# هندسة الحبّة بالنسيج (0..512 أفقيًا، 0..128 رأسيًا) وصندوق التسمية بالبكسل،
# مضبوطة ليكون النسيج بكسلات: sx = w/512، sy = h/128.
LABEL = {"name": "إثبات", "x": 0, "y": 0, "w": 512, "h": 128, "visible": True,
         "pill": {"u0": 40.0, "u1": 480.0, "v0": 26.0, "v1": 102.0}}
PILL = (84, 112, 524, 188)  # (x0, y0, x1, y1) بالبكسل: 300-256+40 … 300-256+480


def build(path, ground, border, fill):
    img = Image.new("RGB", (CW, CH), ground)
    d = ImageDraw.Draw(img)
    x0, y0, x1, y1 = PILL
    d.rectangle([x0, y0, x1, y1], fill=fill)
    if border is not None:
        d.rectangle([x0, y0, x1, y1], outline=border, width=2)
    img.save(path)


def measure(shot, meta):
    r = subprocess.run([sys.executable, TOOL, shot, meta], capture_output=True, text=True)
    if r.returncode != 0:
        print(r.stderr[-800:])
        raise SystemExit("label-ink.py فشل")
    return json.loads(r.stdout)


def run(name, ground, border, fill, expect):
    with tempfile.TemporaryDirectory() as td:
        shot = os.path.join(td, "plant.png")
        meta = os.path.join(td, "plant.json")
        build(shot, ground, border, fill)
        with open(meta, "w", encoding="utf-8") as f:
            json.dump({"cx": CW / 2, "cy": CH / 2, "dsf": 1, "cw": CW, "ch": CH,
                       "labels": [LABEL]}, f)
        out = measure(shot, meta)
        e = out["labels"][0]["edges"]
        worst = min(e.values())
        ok = abs(worst - expect) <= 0.02
        print(f"{'✓' if ok else '✗'} {name}: أدنى ضلع {worst:.3f} (المتوقّع {expect:.2f}) · {e}")
        return ok


def main():
    ok = True
    # 1) حدّ غير برتقالي إطلاقًا على أرض داكنة — الحالة التي كانت البوّابة تعمى عنها
    ok &= run("حدّ أزرق مخضرّ على أرض داكنة", (18, 26, 40), (0, 190, 200), (18, 26, 40), 1.0)
    # 2) حبّة بلا حدّ: تعبئتها بلون الأرض، فلا يوجد خطّ عند المسار
    ok &= run("بلا حدّ، التعبئة بلون الأرض", (18, 26, 40), None, (18, 26, 40), 0.0)
    # 3) حدّ فاتح على أرض فاتحة: اللون ليس ما يقرّر
    ok &= run("حدّ شبه أبيض على أرض فاتحة", (232, 226, 214), (250, 250, 250), (232, 226, 214), 1.0)
    if not ok:
        print("✗ إثبات مقياس الحدّ: البوّابة لا ترى إلا ما كانت تراه")
        raise SystemExit(1)
    print("✓ إثبات مقياس الحدّ: الحدّ يُوجد بالموضع، والحبّة بلا حدّ تُقرأ صفرًا")


if __name__ == "__main__":
    main()
