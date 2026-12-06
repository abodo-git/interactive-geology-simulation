#!/usr/bin/env python3
"""قياس تباين كل كلمة مطبوعة على الورق، لا الحكم على الرسم ككل.

الطريقة: نطبع الصفحة بـ Chrome، نستخرج مستطيل كل كلمة بـ pdftotext -bbox،
نحوّل الصفحة إلى صورة بـ pdftoppm، ثم لكل كلمة: لون الحبر = أغمق 10% من بكسلات
مستطيلها، ولون الورق = أكثر لون متكرر في حلقة حول المستطيل. النسبة بمعادلة WCAG.

سُجّل بعد أن حكمتُ على مخطط الصخور بأنه «سليم» لأن شرائح العمليات فيه 9.2:1،
بينما عناوين العقد كانت أبيض على تعبئة باهتة بنسبة 1.16–1.64، أي أربع دوائر
ملوّنة بلا أسماء على ورقة الطالب.
"""
import json
import os
import re
import subprocess
import sys
import tempfile
from collections import Counter
from pathlib import Path

from PIL import Image

MIN_CONTRAST = 4.5
DPI = 150


def run(cmd, **kw):
    return subprocess.run(cmd, capture_output=True, text=True, timeout=180, **kw)


def lum(rgb):
    def f(c):
        c = c / 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (f(x) for x in rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(a, b):
    la, lb = lum(a), lum(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


def print_pdf(url, out):
    chrome = None
    for b in ("google-chrome", "google-chrome-stable", "chromium"):
        if subprocess.run(["which", b], capture_output=True).returncode == 0:
            chrome = b
            break
    if not chrome:
        sys.exit("✗ لا Chrome")
    r = run([chrome, "--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars",
             "--no-pdf-header-footer", "--window-size=1440,1000", "--virtual-time-budget=" + os.environ.get("PRINT_BUDGET", "9000"),
             f"--print-to-pdf={out}", url])
    if not Path(out).exists():
        raise RuntimeError(f"فشلت طباعة {url}: {r.stderr[-200:]}")


def words_of(pdf):
    r = run(["pdftotext", "-bbox", pdf, "-"])
    out = []
    page = 0
    for line in r.stdout.splitlines():
        if "<page" in line:
            page += 1
        m = re.search(r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">(.*?)</word>', line)
        if m:
            out.append((page, *(float(g) for g in m.groups()[:4]), m.group(5)))
    return out


_CACHE = {}


def page_image(page_png):
    if page_png not in _CACHE:
        _CACHE[page_png] = Image.open(page_png).convert("RGB")
    return _CACHE[page_png]


def measure(page_png, box, scale):
    img = page_image(page_png)
    x0, y0, x1, y1 = (int(round(v * scale)) for v in box)
    x0, y0 = max(0, x0), max(0, y0)
    x1, y1 = min(img.width, x1), min(img.height, y1)
    if x1 - x0 < 2 or y1 - y0 < 2:
        return None
    crop = img.crop((x0, y0, x1, y1))
    px = list(crop.getdata())
    if not px:
        return None
    # الحبر هو البكسل الأشد اختلافًا عن الورق: أغمق أو أفتح، لا الأغمق فقط،
    # فالنص الأبيض على تعبئة باهتة لا يُكشف إن بحثنا عن الأغمق وحده.
    ordered = sorted(px, key=lum)
    p2 = ordered[: max(1, len(px) // 50)]
    p98 = ordered[-max(1, len(px) // 50):]
    dark = tuple(sum(c[i] for c in p2) // len(p2) for i in range(3))
    light = tuple(sum(c[i] for c in p98) // len(p98) for i in range(3))
    # حلقة حول الكلمة = الورق
    ring = []
    for x in range(max(0, x0 - 4), min(img.width, x1 + 4)):
        for y in (max(0, y0 - 4), max(0, y0 - 3), min(img.height - 1, y1 + 3), min(img.height - 1, y1 + 4)):
            ring.append(img.getpixel((x, y)))
    for y in range(max(0, y0 - 4), min(img.height, y1 + 4)):
        for x in (max(0, x0 - 4), max(0, x0 - 3), min(img.width - 1, x1 + 3), min(img.width - 1, x1 + 4)):
            ring.append(img.getpixel((x, y)))
    if not ring or len(px) < 12:
        return None
    bg = Counter(ring).most_common(1)[0][0]
    cd, cl = contrast(dark, bg), contrast(light, bg)
    ink = dark if cd >= cl else light
    return max(cd, cl), ink, bg


def check(base, routes):
    tmp = tempfile.mkdtemp(prefix="contrast-")
    fails = []
    total = 0
    for route in routes:
        pdf = os.path.join(tmp, f"{route}.pdf")
        print_pdf(f"{base}#/{route}", pdf)
        r = run(["pdftoppm", "-png", "-r", str(DPI), pdf, os.path.join(tmp, route)])
        pages = sorted(Path(tmp).glob(f"{route}-*.png"))
        scale = DPI / 72.0
        words = words_of(pdf)
        worst = None
        for (page, x0, y0, x1, y1, word) in words:
            if page - 1 >= len(pages):
                continue
            res = measure(str(pages[page - 1]), (x0, y0, x1, y1), scale)
            if not res:
                continue
            c, ink, bg = res
            total += 1
            if worst is None or c < worst[0]:
                worst = (c, word, ink, bg)
            if c < MIN_CONTRAST:
                fails.append((route, word, round(c, 2), ink, bg))
        print(f"{route}: أسوأ تباين {round(worst[0], 2) if worst else '—'} عند «{worst[1] if worst else ''}»")
    print(f"\nكلمات مقيسة: {total}")
    if fails:
        fails.sort(key=lambda f: f[2])
        print(f"✗ {len(fails)} كلمة تحت {MIN_CONTRAST}:1")
        for route, word, c, ink, bg in fails[:15]:
            print(f"   {route} «{word}» {c}:1  حبر {ink} على {bg}")
        return 1
    print(f"✓ كل الكلمات المطبوعة ≥ {MIN_CONTRAST}:1")
    return 0


if __name__ == "__main__":
    base = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4340/"
    routes = sys.argv[2:] or ["layers", "waves", "quake", "volcano", "plates", "rock", "time"]
    sys.exit(check(base, routes))
