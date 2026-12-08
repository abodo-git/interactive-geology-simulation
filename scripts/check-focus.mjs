// حدّ لوحة المفاتيح: جولة Tab حقيقية على كل عنصر قابل للتركيز في كل معمل.
// لماذا: قياس سابق نادِيت فيه focus() من السكربت وأبلغت أن 19–27 عنصرًا بلا
// مؤشر تركيز. Chrome لا يفعّل :focus-visible على تركيز برمجي، فقاست الأداة
// حالة لا يدخلها مستخدم لوحة مفاتيح. هذه الأداة تضغط Tab فعليًا وتقرأ النمط
// المحسوب قبل التركيز وبعده، وتفشل إذا لم يتغيّر شيء.
import "./lib/self-wrap.mjs";
import { closeTree } from "./lib/chrome-lifecycle.mjs";
import { spawn, execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const PORT_WEB = 4300 + Math.floor(Math.random() * 400);
const BASE = process.env.FOCUS_BASE || `http://127.0.0.1:${PORT_WEB}/`;
const PORT = 9358;
const ALL = ["layers", "volcano", "quake", "plates", "waves", "rock", "time"];
const ROUTES = process.argv.slice(2).length ? process.argv.slice(2) : ALL;

// الغرس: إلغاء كل حلقات التركيز. البوّابة يجب أن ترى عنصرًا يُبلَغ بالـTab وبلا
// مؤشر. لا يُغرس شقّ «لم يُبلَغ بالـTab»، فسطر النجاح يقول ذلك.
const PLANT = process.env.FOCUS_PLANT === "noring";
const MAX_STOPS = 80;
// إن قُتل الفحص قبل أن ينتهي فهو لم ينجح: نصرّح بالفشل بدل أن يمرّ بصمت
for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => { console.error(`\n✗ قُتل الفحص بـ${sig} قبل أن يكمل — لا يُعدّ ناجحًا`); process.exit(1); });


let server = null;
if (!process.env.FOCUS_BASE) server = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PORT_WEB), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
const stopServer = () => { try { server?.kill("SIGKILL"); } catch { /* انتهى */ } };
process.on("exit", stopServer);

const chrome = ["google-chrome", "google-chrome-stable", "chromium"]
  .find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
if (!chrome) { console.error("✗ لا Chrome"); process.exit(1); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < 200; i++) {
  try { const r = await fetch(BASE); if (r.ok) break; } catch { /* لم يجهز */ }
  await sleep(300);
}

const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`,
  "--user-data-dir=/tmp/cdp-focus", "about:blank"], { stdio: "ignore" });
let page;
for (let i = 0; i < 200; i++) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    page = list.find((t) => t.type === "page");
    if (page) break;
  } catch { /* لم يجهز */ }
  await sleep(250);
}
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map();
ws.onmessage = (m) => { const x = JSON.parse(m.data); if (x.id && pending.has(x.id)) { pending.get(x.id)(x); pending.delete(x.id); } };
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true })).result?.result?.value;

await send("Page.enable");
await send("Runtime.enable");
await send("Network.enable");
await send("Network.setCacheDisabled", { cacheDisabled: true });
await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });

// بصمة النمط التي تكشف مؤشر التركيز
const STYLE = `(el) => {
  const s = getComputedStyle(el);
  return [s.outlineStyle, s.outlineWidth, s.outlineColor, s.boxShadow, s.backgroundColor, s.borderColor, s.textDecorationLine].join("|");
}`;

const COLLECT = `(() => {
  const style = ${STYLE};
  const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
  const nameOf = (el) => {
    const al = el.getAttribute("aria-label"); if (al) return al.trim().slice(0, 30);
    const lb = el.getAttribute("aria-labelledby");
    if (lb) { const t = lb.split(/\\s+/).map((i) => document.getElementById(i)?.textContent || "").join(" ").trim(); if (t) return t.slice(0, 30); }
    const t = (el.textContent || "").replace(/\\s+/g, " ").trim(); if (t) return t.slice(0, 30);
    if (el.title) return el.title.slice(0, 30);
    const ph = el.getAttribute("placeholder"); if (ph) return ph.slice(0, 30);
    return "";
  };
  const key = (el) => { el.dataset.focusKey = "k" + Math.random().toString(36).slice(2, 8); return el.dataset.focusKey; };
  const sel = (el) => {
    const parts = []; let e = el;
    while (e && e.nodeType === 1 && parts.length < 3) {
      let s = e.tagName.toLowerCase();
      const c = typeof e.className === "string" ? e.className.trim() : "";
      if (c) s += "." + c.split(/\\s+/).slice(0, 2).join(".");
      parts.unshift(s); e = e.parentElement;
    }
    return parts.join(">");
  };
  const list = [...document.querySelectorAll('a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])')]
    .filter(vis).filter((el) => !el.disabled && el.tabIndex >= 0);
  const map = {};
  list.forEach((el) => { const k = key(el); map[k] = { name: nameOf(el), tag: el.tagName.toLowerCase(), sel: sel(el), base: style(el), positive: el.tabIndex > 0 }; });
  return JSON.stringify({ count: list.length, map });
})()`;

const PROBE = `(() => {
  const el = document.activeElement;
  if (!el || el === document.body) return JSON.stringify({ body: true });
  const style = ${STYLE};
  return JSON.stringify({ key: el.dataset.focusKey || null, tag: el.tagName.toLowerCase(),
    name: (el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 30),
    now: style(el), focusVisible: el.matches(":focus-visible"), tabIndex: el.tabIndex });
})()`;

// keydown وحده ينقل التركيز؛ keyUp كان رحلة شبكة إضافية بلا أثر.
const tab = async () => {
  await send("Input.dispatchKeyEvent", { type: "rawKeyDown", windowsVirtualKeyCode: 9, code: "Tab", key: "Tab" });
  await sleep(35);
};

const results = [];
let failures = 0;
for (const route of ROUTES) {
  await send("Page.navigate", { url: `${BASE}#/${route}` });
  await sleep(2200);
  const t0 = Date.now();
  if (PLANT && results.length === 0) {
    await evaluate(`(() => { const st = document.createElement('style'); st.textContent = '*{outline:none!important;box-shadow:none!important}'; document.head.appendChild(st); return 1; })()`);
  }
  const c = JSON.parse(await evaluate(COLLECT));
  const seen = new Map();
  let prevKey = null, repeats = 0;
  for (let i = 0; i < Math.min(c.count + 4, MAX_STOPS); i++) {
    await tab();
    const p = JSON.parse(await evaluate(PROBE));
    if (p.body) break;
    if (p.key && p.key === prevKey) { repeats++; if (repeats > 1) break; } else repeats = 0;
    prevKey = p.key;
    const meta = p.key ? c.map[p.key] : null;
    if (!meta) continue;
    if (seen.has(p.key)) continue;
    seen.set(p.key, { name: meta.name, tag: meta.tag, sel: meta.sel, ring: meta.base !== p.now, focusVisible: p.focusVisible, positive: meta.positive });
  }
  const unreached = Object.entries(c.map).filter(([k]) => !seen.has(k)).map(([, v]) => `${v.tag}:${v.sel}`);
  const noRing = [...seen.values()].filter((v) => !v.ring).map((v) => `${v.tag}:${v.sel}`);
  const ok = unreached.length === 0 && noRing.length === 0;
  if (!ok) failures++;
  results.push({ route, focusables: c.count, reached: seen.size, noRing: noRing.length, unreached: unreached.length, noRingList: noRing.slice(0, 5), unreachedList: unreached.slice(0, 5) });
  console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${ok ? "✓" : "✗"} ${route}: ${c.count} عنصرًا، ${seen.size} بالـTab، بلا حلقة ${noRing.length}، غير مُبلوغ ${unreached.length}`);
  noRing.slice(0, 4).forEach((s) => console.error(`   بلا مؤشر: ${s}`));
  unreached.slice(0, 4).forEach((s) => console.error(`   لم يُبلغ بالـTab: ${s}`));
}
writeFileSync("/tmp/focus-table.json", JSON.stringify(results, null, 1));
ws.close();
closeTree(proc);
stopServer();
if (PLANT) {
  if (!failures) { console.error("✗ الغرس لم يُكشف — أُلغيت كل حلقات التركيز ومرّت كل المسارات"); process.exit(1); }
  console.log(`✓ الغرس كُشف: ${failures} من ${ROUTES.length} مسارًا سقط بحلقة مفقودة بعد إلغاء كل الحلقات؛ وشقّ «لم يُبلَغ بالـTab» لم يُغرس فلم يُشهَد أحمر`);
  process.exit(0);
}
if (failures) { console.error(`\n✗ ${failures} من ${ROUTES.length} معامل فيها عنصر بلا مؤشر تركيز أو لا يُبلغ بالـTab`); process.exit(1); }
console.log(`\n✓ ${ROUTES.length} معامل: كل عنصر قابل للتركيز يُبلغ بالـTab وله مؤشر · الحلقة وحدها غُرست؛ شقّ البلاغ بالـTab لم يُشهَد أحمر`);
// الخروج الصريح: بلا هذا يبقى المقبس مفتوحًا فيُقتل الفحص بعد أن يقول إنه نجح
process.exit(0);
