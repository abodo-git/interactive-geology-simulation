// حراسة الطباعة: كل معمل من المعامل الستة يجب أن يُطبع بجسم حقيقي لا برأس فارغ.
// الطريقة: نبني dist، نخدمه بـ vite preview محلياً، نطبع كل مسار إلى PDF بـ Chrome، ونعدّ أسطر النص.
// الخلفية: جذر المختبر flex h-full واللوحة مثبتة absolute، فكان الصندوق ينهار على الورق
// ويُقصّ كل شيء، فتخرج ثلاثة معامل برأس فقط (4 أسطر). هذه الحراسة تمنع عودة ذلك بصمت.
import { spawn, execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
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
const ROUTES = [
  { route: "layers", minLines: 10 },
  { route: "waves", minLines: 20, minPages: 2 },
  { route: "quake", minLines: 20 },
  { route: "volcano", minLines: 20 },
  { route: "plates", minLines: 10 },
  { route: "rock", minLines: 10 },
  { route: "time", minLines: 20 },
];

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

const preview = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });

try {
  if (!(await up())) { console.error("✗ لم يقم خادم المعاينة على " + ORIGIN); process.exit(1); }
  const rows = [];
  let failed = 0;
  for (const r of ROUTES) {
    const pdf = join(tmpdir(), `print-${r.route}.pdf`);
    try {
      execFileSync(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars",
        "--no-pdf-header-footer", "--window-size=1440,1000", "--virtual-time-budget=9000",
        `--print-to-pdf=${pdf}`, `${ORIGIN}/#/${r.route}`], { stdio: "ignore", timeout: 40000 });
    } catch (e) {
      console.error(`✗ ${r.route}: فشلت الطباعة (${e.message})`); failed++; continue;
    }
    const text = execFileSync("pdftotext", [pdf, "-"], { encoding: "utf8" });
    const lines = text.split("\n").filter((l) => l.replace(/[\u200e\u200f\u202a-\u202e]/g, "").trim().length > 0).length;
    const pages = Number((execFileSync("pdfinfo", [pdf], { encoding: "utf8" }).match(/^Pages:\s+(\d+)/m) || [, 0])[1]);
    const bad = [];
    if (lines < r.minLines) bad.push(`نص ${lines} سطراً < ${r.minLines}`);
    if (r.minPages && pages < r.minPages) bad.push(`${pages} صفحة < ${r.minPages}`);
    rows.push(`${r.route.padEnd(8)} ${String(lines).padStart(4)} سطراً  ${String(pages).padStart(2)} صفحة  ${bad.length ? "✗ " + bad.join("، ") : "✓"}`);
    if (bad.length) failed++;
    await wait(1200); // فاصل بين نسخ Chrome: التشغيل المتلاحق كان يعلّق أحياناً
  }
  console.log(rows.join("\n"));
  if (failed) { console.error(`✗ ${failed} من ${ROUTES.length} معامل تطبع ناقصة`); process.exitCode = 1; }
  else console.log(`✓ الطباعة سليمة: ${ROUTES.length} معامل بجسم حقيقي`);
} finally {
  preview.kill("SIGTERM");
}
