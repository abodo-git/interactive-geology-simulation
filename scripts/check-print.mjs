// حراسة الطباعة: كل معمل من المعامل الستة يجب أن يُطبع بجسم حقيقي لا برأس فارغ.
// الطريقة: نبني dist، نخدمه بـ vite preview محلياً، نطبع كل مسار إلى PDF بـ Chrome، ونعدّ أسطر النص.
// الخلفية: جذر المختبر flex h-full واللوحة مثبتة absolute، فكان الصندوق ينهار على الورق
// ويُقصّ كل شيء، فتخرج ثلاثة معامل برأس فقط (4 أسطر). هذه الحراسة تمنع عودة ذلك بصمت.
import { spawn, execFileSync } from "node:child_process";
import { inflateSync } from "node:zlib";
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";

const DIST = resolve("dist");
if (!existsSync(join(DIST, "index.html"))) {
  console.error("✗ لا يوجد dist — شغّل npm run build أولاً.");
  process.exit(1);
}

const chrome = ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"]
  .find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
if (!chrome) { console.error("✗ لم أجد Chrome لطباعة الصفحات."); process.exit(1); }
const has = (b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } };
if (!has("pdftotext") || !has("pdfinfo")) { console.error("✗ أحتاج pdftotext وpdfinfo (poppler-utils)."); process.exit(1); }

// المسارات الستة. الحد الأدنى مشتق من قياس فعلي بخصم هامش (المعامل السليمة 40–60 سطراً، والفارغة 4).
// ما يُسقطه الغرس فعلًا، مقيسًا لا مُدَّعى: المسارات التي تطبع جسمها داخل
// .lab-stage. البقية تطبع خارجها، فالبوّابة عليها لم تُشاهَد حمراء. volcano
// تسقط بالنصّ القصير لكنها فشلت مرّة بانهزام Chrome (40 ث) — تقلّب منفصل عن الغرس.
const PRINT_PLANT_REACH = ["quake", "volcano", "plates"];
const ROUTES = [
  { route: "layers", minLines: 10 },
  { route: "waves", minLines: 20, minPages: 2 },
  { route: "quake", minLines: 20 },
  { route: "volcano", minLines: 20 },
  { route: "plates", minLines: 12 },
  { route: "rock", minLines: 10 },
  { route: "time", minLines: 20 },
];

// مُرشِّح تطوير: PRINT_ONLY=plates يطبع بعض المسارات. سطر النجاح يذكر
// المطبوع من الكلّ، فلا يقرأ تشغيلٌ مُرشَّح كتشغيلٍ كامل.
const ONLY = (process.env.PRINT_ONLY || "").split(",").map((x) => x.trim()).filter(Boolean);
const MINE = ONLY.length ? ROUTES.filter((r) => ONLY.includes(r.route)) : ROUTES;

const PORT = 4178;
const ORIGIN = `http://127.0.0.1:${PORT}`;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const up = async () => {
  for (let i = 0; i < 200; i++) {
    try {
      const res = await fetch(ORIGIN + "/", { signal: AbortSignal.timeout(1500) });
      if (res.ok) return true;
    } catch { /* الخادم لم يجهز بعد */ }
    await wait(500);
  }
  return false;
};

// الغرس: PRINT_PLANT=1 يُضيف إلى dist/index.html قاعدة طباعة تُخفي جسم المختبر،
// ويجب أن تخرج المعامل كلها حمراء ثم يُعاد الملف. غرسٌ على المخرجات نفسها، لأن
// ما يُطبع هو dist لا المصدر.
// ثلاث حالات غرس، كلٌّ يستهدف ادّعاءً مختلفًا في هذه البوّابة:
//   1        يخفي .lab-stage            → يجب أن يسقط عدّ أسطر النصّ
//   uniform  يجعل اللقطة لونًا واحدًا   → يجب أن يسقط قياس التباين
//   frozen   يجمّد أول لقطة             → يجب أن يسقط فرق تغيير الحالة
const PLANT = process.env.PRINT_PLANT || "";
// في CI الغرس لا يُقلَب: البوّابة تحكم كما تحكم في أي يوم، فالأحمر هو المتوقّع
// والأخضر يعني أن الغرس لم يشتعل — ويُقال ذلك صراحةً لا بصمت.
const PLANT_CI = process.env.PRINT_PLANT_CI === "1";
const PLANT_HTML = {
  "1": "<style>@media print{.lab-stage{display:none!important}}</style>",
  uniform: "<script>(function(){var o=HTMLCanvasElement.prototype.toDataURL;HTMLCanvasElement.prototype.toDataURL=function(){var c=document.createElement('canvas');c.width=this.width||8;c.height=this.height||8;var g=c.getContext('2d');g.fillStyle='#0a0a0a';g.fillRect(0,0,c.width,c.height);return o.call(c);};})();</script>",
  frozen: "<script>(function(){var o=HTMLCanvasElement.prototype.toDataURL,first=null;HTMLCanvasElement.prototype.toDataURL=function(){if(!first)first=o.call(this);return first;};})();</script>",
};
const INDEX = join(DIST, "index.html");
const originalHtml = PLANT ? readFileSync(INDEX, "utf8") : null;
if (PLANT) {
  if (!PLANT_HTML[PLANT]) { console.error(`✗ غرس مجهول: ${PLANT}`); process.exit(1); }
  writeFileSync(INDEX, originalHtml.replace("</head>", PLANT_HTML[PLANT] + "</head>"));
}
const restore = () => { if (PLANT) { try { writeFileSync(INDEX, originalHtml); } catch { /* */ } } };
process.on("exit", restore);

const preview = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });

try {
  if (!(await up())) { console.error("✗ لم يقم خادم المعاينة على " + ORIGIN); process.exit(1); }
  const rows = [];
  const plantHits = [];
  let failed = 0, textFailed = 0;
  for (const r of MINE) {
    const pdf = join(tmpdir(), `print-${r.route}.pdf`);
    try {
      execFileSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars",
        "--no-pdf-header-footer", "--window-size=1440,1000", "--virtual-time-budget=9000",
        `--print-to-pdf=${pdf}`, `${ORIGIN}/#/${r.route}`], { stdio: "ignore", timeout: 90000 });
    } catch (e) {
      // محاولة ثانية قبل الحكم: السقف الزمني (90 ث) صار أعلى من أي طباعة
      // قِيست (14–27 ث)، فإن انقضى فالشكّ في الجهاز لا في الصفحة.
      try {
        execFileSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars",
          "--no-pdf-header-footer", "--window-size=1440,1000", "--virtual-time-budget=9000",
          `--print-to-pdf=${pdf}`, `${ORIGIN}/#/${r.route}`], { stdio: "ignore", timeout: 90000 });
      } catch (e2) {
        console.error(`✗ ${r.route}: فشلت الطباعة مرّتين (${e2.message})`); failed++; continue;
      }
    }
    const text = execFileSync("pdftotext", [pdf, "-"], { encoding: "utf8" });
    const lines = text.split("\n").filter((l) => l.replace(/[\u200e\u200f\u202a-\u202e]/g, "").trim().length > 0).length;
    const pages = Number((execFileSync("pdfinfo", [pdf], { encoding: "utf8" }).match(/^Pages:\s+(\d+)/m) || [, 0])[1]);
    const bad = [];
    if (lines < r.minLines) bad.push(`نص ${lines} سطراً < ${r.minLines}`);
    if (r.minPages && pages < r.minPages) bad.push(`${pages} صفحة < ${r.minPages}`);
    rows.push(`${r.route.padEnd(8)} ${String(lines).padStart(4)} سطراً  ${String(pages).padStart(2)} صفحة  ${bad.length ? "✗ " + bad.join("، ") : "✓"}`);
    if (PLANT && bad.some((b) => b.startsWith("نص"))) plantHits.push(r.route);
    if (bad.length) { failed++; textFailed++; }
    await wait(1200); // فاصل بين نسخ Chrome: التشغيل المتلاحق كان يعلّق أحياناً
  }
  console.log(rows.join("\n"));

  // ── لقطة الصفائح على الورق ────────────────────────────────────────────
  // وجود <img> أو سلسلة base64 لا يثبت صورة: Chrome في CI قد يرسم برمجيًا
  // فيخرج مربّع بلون واحد. فتُستخرج الصورة من PDF الطباعة نفسه، تُفكّ إلى
  // بكسلات، ويُقاس تباينها. ثم تُطبع ثانيةً بعد إطفاء «الأسماء»، ويُشترط أن
  // تختلف الصورة — لقطة من حالة غير الحالة المعروضة عيبٌ لا تجميل.
  const CAP = { minSd: 8, minBuckets: 6, minW: 600, minH: 300, minDiff: 0.5 };
  const capFails = [];
  const capNotes = [];
  const decodePng = (buf) => {
    let p = 8, w = 0, h = 0, bd = 0, ct = 0, il = 0; const idat = [];
    while (p < buf.length) {
      const len = buf.readUInt32BE(p); const type = buf.toString("ascii", p + 4, p + 8);
      const data = buf.subarray(p + 8, p + 8 + len);
      if (type === "IHDR") { w = data.readUInt32BE(0); h = data.readUInt32BE(4); bd = data[8]; ct = data[9]; il = data[12]; }
      else if (type === "IDAT") idat.push(data);
      else if (type === "IEND") break;
      p += 12 + len;
    }
    const raw = inflateSync(Buffer.concat(idat));
    const ch = ct === 2 ? 3 : ct === 0 ? 1 : ct === 6 ? 4 : 0;
    if (!ch || bd !== 8 || il !== 0) throw new Error(`صيغة PNG غير مدعومة: ct=${ct} bd=${bd} il=${il}`);
    const stride = w * ch; const out = Buffer.alloc(h * stride); let o = 0;
    for (let y = 0; y < h; y++) {
      const f = raw[o++]; const line = raw.subarray(o, o + stride); o += stride;
      const cur = out.subarray(y * stride, (y + 1) * stride);
      const prev = y ? out.subarray((y - 1) * stride, y * stride) : null;
      for (let x = 0; x < stride; x++) {
        const a = x >= ch ? cur[x - ch] : 0; const b = prev ? prev[x] : 0;
        const c = (prev && x >= ch) ? prev[x - ch] : 0; let v = line[x];
        if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
        else if (f === 4) {
          const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c);
          v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        }
        cur[x] = v & 255;
      }
    }
    return { w, h, ch, px: out };
  };
  const luminance = (img) => {
    const { w, h, ch, px } = img; const lum = new Float64Array(w * h); let sum = 0;
    for (let i = 0, j = 0; i < w * h; i++, j += ch) {
      const l = ch === 1 ? px[j] : 0.299 * px[j] + 0.587 * px[j + 1] + 0.114 * px[j + 2];
      lum[i] = l; sum += l;
    }
    const mean = sum / (w * h); let v = 0;
    for (let i = 0; i < lum.length; i++) { const d = lum[i] - mean; v += d * d; }
    const buckets = new Set(); for (let i = 0; i < lum.length; i++) buckets.add(Math.round(lum[i] / 8));
    return { w, h, mean, sd: Math.sqrt(v / lum.length), buckets: buckets.size, lum };
  };
  const firstImage = (pdf) => {
    const d = mkdtempSync(join(tmpdir(), "print-img-"));
    execFileSync("pdfimages", ["-png", "-f", "1", "-l", "1", pdf, join(d, "im")], { stdio: "ignore" });
    const f = readdirSync(d).filter((n) => n.endsWith(".png"));
    return f.length ? decodePng(readFileSync(join(d, f[0]))) : null;
  };
  const captureShots = async () => {
    const cport = 9700 + Math.floor(Math.random() * 200);
    const cproc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${cport}`,
      `--user-data-dir=/tmp/cdp-printcap-${process.pid}`, "about:blank"], { stdio: "ignore" });
    try {
      let page = null;
      for (let i = 0; i < 240 && !page; i++) {
        try { page = (await (await fetch(`http://127.0.0.1:${cport}/json/list`)).json()).find((t) => t.type === "page"); } catch { /* يبدأ */ }
        if (!page) await wait(250);
      }
      if (!page) throw new Error("لم يفتح المتصفح");
      const ws = new WebSocket(page.webSocketDebuggerUrl);
      await new Promise((r) => { ws.onopen = r; });
      let n = 0; const pend = new Map();
      ws.onmessage = (m) => { const o = JSON.parse(m.data); if (o.id && pend.has(o.id)) { pend.get(o.id)(o); pend.delete(o.id); } };
      const send = (method, params = {}) => new Promise((r) => { const i = ++n; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
      await send("Page.enable"); await send("Runtime.enable");
      await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
      await send("Page.navigate", { url: `${ORIGIN}/#/plates` }); await wait(3000);
      const shot = async (file) => {
        const r = await send("Page.printToPDF", { printBackground: true, preferCSSPageSize: true, displayHeaderFooter: false });
        if (!r.result?.data) throw new Error("لم يُرجع المتصفح PDF");
        writeFileSync(file, Buffer.from(r.result.data, "base64"));
      };
      await shot(join(tmpdir(), "print-capture-a.pdf"));
      const clicked = (await send("Runtime.evaluate", {
        expression: `(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('الأسماء')); if (!b) return false; b.click(); return true; })()`,
        returnByValue: true,
      })).result?.result?.value;
      if (!clicked) throw new Error("لم أجد زرّ «الأسماء» لأغيّر الحالة");
      await wait(900);
      await shot(join(tmpdir(), "print-capture-b.pdf"));
      ws.close();
    } finally { try { cproc.kill("SIGTERM"); } catch { /* انتهى */ } }
  };
  try {
    await captureShots();
    // لا صورة في الورقة إخفاقٌ له رسالته، لا استثناء يُسقِط الفحص كلّه:
    // الغرس الأول (إخفاء .lab-stage) أنتج هذا بالضبط.
    const rawA = firstImage(join(tmpdir(), "print-capture-a.pdf"));
    const rawB = firstImage(join(tmpdir(), "print-capture-b.pdf"));
    if (!rawA || !rawB) throw new Error("ورقة الصفائح بلا صورة: الطباعة لم تحمل لقطة القماش");
    const A = luminance(rawA);
    const B = luminance(rawB);
    if (A.w < CAP.minW || A.h < CAP.minH) capFails.push(`لقطة الصفائح ${A.w}×${A.h} والأرضية ${CAP.minW}×${CAP.minH}`);
    if (!(A.sd >= CAP.minSd)) capFails.push(`لقطة الصفائح باهتة: انحراف ${A.sd.toFixed(1)} والأرضية ${CAP.minSd} — صورة بلون واحد لا تُعدّ صورة`);
    if (!(A.buckets >= CAP.minBuckets)) capFails.push(`لقطة الصفائح ${A.buckets} مستوى سطوع والأرضية ${CAP.minBuckets}`);
    let diff = 0;
    for (let i = 0; i < A.lum.length; i++) diff += Math.abs(A.lum[i] - B.lum[i]);
    diff /= A.lum.length;
    if (!(diff >= CAP.minDiff)) capFails.push(`إطفاء «الأسماء» غيّر الصورة بمقدار ${diff.toFixed(2)} فقط والأرضية ${CAP.minDiff} — اللقطة لا تتبع الحالة المعروضة`);
    capNotes.push(`اللقطة ${A.w}×${A.h} انحراف ${A.sd.toFixed(1)} · ${A.buckets} مستوى · فرق تغيير الحالة ${diff.toFixed(2)}`);
  } catch (e) {
    capFails.push(`تعذّر فحص لقطة الصفائح: ${e.message}`);
  }
  for (const f of capFails) console.error("✗ " + f);
  if (capFails.length) failed++;

  if (PLANT && PLANT_CI) {
    restore();
    if (failed) {
      console.log(`⚠ غرس «${PLANT}» اشتعل كما هو متوقّع: ${failed} إخفاق. هذا أحمر مقصود، لا انحدار على main.`);
      process.exit(1);
    }
    console.error(`✗ غرس «${PLANT}» لم يشتعل: كل الفحوص مرّت خضراء، فالبوّابة لم تُثبت أنها ترى هذا العيب.`);
    process.exit(0);
  }
  if (PLANT) {
    // يُحكم على الغرس بما يزعم إسقاطه، لا على أيّ حمرة: غرسٌ يسقط لسبب آخر
    // لا يثبت أن البوّابة ترى العيب الذي غُرس.
    const capBland = capFails.some((f) => f.includes("باهتة") || f.includes("مستوى سطوع"));
    const capFrozen = capFails.some((f) => f.includes("لا تتبع الحالة"));
    const proven = PLANT === "1" ? plantHits.length > 0 : PLANT === "uniform" ? capBland : capFrozen;
    if (!proven) { console.error(`✗ الغرس «${PLANT}» لم يُكشف`); process.exitCode = 1; }
    else if (PLANT === "1") console.log(`✓ الغرس كُشف: ${plantHits.length} من ${ROUTES.length} (${plantHits.join("، ")}) سقطت بنصّ قصير بعد إخفاء .lab-stage؛ وما عداها لم يُسقطه هذا الغرس`);
    else if (PLANT === "uniform") console.log("✓ الغرس كُشف: لقطة بلون واحد أسقطت قياس التباين — وجود <img> أو سلسلة base64 لا يكفي، والباقي مرّ");
    else console.log("✓ الغرس كُشف: تجميد أول لقطة أسقط فرق تغيير الحالة — اللقطة لا تتبع الحالة المعروضة، والباقي مرّ");
    restore();
    process.exit(process.exitCode || 0);
  }
  if (failed) { console.error(`✗ إخفاق في الطباعة: ${textFailed} من ${ROUTES.length} معامل بنصّ ناقص، و${capFails.length} إخفاق لقطة`); process.exitCode = 1; }
  else console.log(`✓ الطباعة سليمة: ${MINE.length} من ${ROUTES.length} معامل بجسم حقيقي · ${capNotes.join("")} · لقطة الصفائح وحدها مقيسة بكسلًا؛ المعامل الستة الأخرى تُقاس بالنصّ لا بالصورة · وغرس الطباعة لا يُسقط إلا ${PRINT_PLANT_REACH.join("، ")} — البقية تطبع جسمها خارج .lab-stage، فلم يُشهَد أن هذه البوّابة تُسقطها على عيب حقيقي`);
} finally {
  preview.kill("SIGTERM");
}
