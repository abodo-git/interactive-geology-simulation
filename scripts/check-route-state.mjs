// بوّابة حالة الرابط: الصفحة المركّبة تتبع رابطها.
//
// لماذا: كل صفحة تقرأ معاملًا من الرابط (بؤرة، حقبة، طبقة، صفيحة، تصنيف) كانت
// تقرأه مرّة واحدة عند التركيب. فمن يفتح رابطًا ثانيًا والصفحة مفتوحة يبقى على
// الحالة الأولى: مختبر الموجات يعرض بؤرة، والرابط يقول أخرى. ورقة العمل وحدها
// أُصلحت أولاً، وهذا النمط كان في خمسة مواضع.
//
// ما تقيسه: لكل صفحة، تُقرأ الحالة المرسومة بعد تبديل الرابط داخل الصفحة نفسها،
// وتُقارن بالحالة المرسومة عند فتح الرابط الثاني من جديد. التبديل داخل الصفحة
// يجب أن ينتهي إلى الشاشة نفسها التي ينتهي إليها الفتح الجديد — لا أقل.
// والإثبات: ROUTE_STATE_PLANT=1 يوقف مستمع hashchange في الصفحة، فيبقى الرسم
// على الحالة الأولى ويجب أن يُقرأ إخفاقًا.
import "./lib/self-wrap.mjs";
import { closeTree } from "./lib/chrome-lifecycle.mjs";
import { spawn, execFileSync } from "node:child_process";

const PORT_WEB = 5900 + Math.floor(Math.random() * 90), PORT = 9700 + Math.floor(Math.random() * 200);
const BASE = `http://127.0.0.1:${PORT_WEB}/`;
const PLANT = process.env.ROUTE_STATE_PLANT === "1";
// نبات الاتجاه المعاكس: النقر لا يكتب الرابط، وهو العطب الذي كان في لوحة الخطة
const WRITE_PLANT = process.env.ROUTE_WRITE_PLANT === "1";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const failures = [], lines = [];

const MARK = {
  unit: `(document.querySelector('[data-selected-unit]')?.innerText || '').trim()`,
  layer: `(document.querySelector('[data-selected-layer]')?.innerText || '').trim()`,
  plate: `(document.querySelector('[data-selected-plate]')?.innerText || '').trim()`,
  times: `document.body.innerText.split(String.fromCharCode(10)).filter((l) => l.indexOf('P: ') === 0).join(' | ')`,
  slide: `(document.querySelector('.present-q')?.innerText || '').trim()`,
};

const CASES = [
  { name: "الموجات ?epi=", a: "#/waves?epi=red-sea", b: "#/waves?epi=cyprus", mark: "times" },
  { name: "الزمن ?era=", a: "#/time?era=hadean", b: "#/time?era=archean", mark: "unit" },
  { name: "الطبقات ?layer=", a: "#/layers?layer=crust", b: "#/layers?layer=upper-mantle", mark: "layer" },
  { name: "الصفائح ?p=", a: "#/plates?p=pacific", b: "#/plates?p=africa", mark: "plate" },
  { name: "العرض ?c=", a: "#/present?c=زلازل", b: "#/present?c=براكين", mark: "slide" },
];

const server = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PORT_WEB), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
const chrome = ["google-chrome", "google-chrome-stable", "chromium"].find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
if (!chrome) { console.error("✗ لا كروم"); process.exit(1); }
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cdp-route-${process.pid}`, "about:blank"], { stdio: "ignore" });
const done = (c) => { try { closeTree(server); closeTree(proc); } catch { /* انتهى */ } process.exit(c); };
let page = null;
for (let i = 0; i < 240 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page"); } catch { /* يبدأ */ } if (!page) await sleep(250); }
if (!page) { console.error("✗ لم يفتح المتصفح"); done(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
ws.onmessage = (m) => { const o = JSON.parse(m.data); if (o.id && pend.has(o.id)) { pend.get(o.id)(o); pend.delete(o.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => {
  const r = await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) console.error("✗ خطأ في الصفحة: " + (r.result.exceptionDetails.exception?.description || "").split(String.fromCharCode(10))[0]);
  return r.result?.result?.value;
};
await send("Page.enable"); await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

const open = async (hash) => { await send("Page.navigate", { url: `${BASE}${hash}` }); await sleep(2200); };
// الصفحات التي تبني كرة WebGL تُركّب الاختيار بعد إنشاء المُصيّر: الانتظار حتى يُرسم
// بدل انتظار مدّة ثابتة، فالمدّة الثابتة تقرأ فراغًا في صفحة لم تنتهِ بعد.
const waitFor = async (expr, ms = 6000) => {
  const until = Date.now() + ms;
  for (;;) {
    const v = await ev(expr);
    if (v || Date.now() > until) return v;
    await sleep(300);
  }
};

const PLAN_MARK = `(() => {
  const chips = [...document.querySelectorAll('button[aria-label^="حصة"]')];
  const pressed = chips.filter((x) => x.getAttribute('aria-pressed') === 'true').map((x) => x.textContent.trim()).join(',');
  const sum = [...document.querySelectorAll('.plan-panel span')].map((s) => s.textContent.trim()).find((t) => /^\\d+ دقيقة$/.test(t)) || '';
  return { hash: location.hash, pressed, sum };
})()`;
const clickChip = (n) => ev(`(() => { const b = [...document.querySelectorAll('button[aria-label^="حصة"]')].find((x) => x.textContent.trim() === '${n}'); if (!b) return false; b.click(); return true; })()`);

const ONLY = process.env.ROUTE_ONLY || "";
for (const c of CASES.filter((x) => !ONLY || x.name.includes(ONLY))) {
  await open(c.a);
  const before = await waitFor(MARK[c.mark]);
  // التبديل داخل الصفحة نفسها: لا إعادة تحميل، بل hashchange كما يقع عند لصق رابط
  if (PLANT) await ev(`(() => { const stop = (e) => e.stopImmediatePropagation(); window.addEventListener('hashchange', stop, true); return 1; })()`);
  await ev(`(() => { window.location.hash = ${JSON.stringify(c.b.replace(/^#/, ""))}; return 1; })()`);
  await sleep(1200);
  const afterSwitch = await waitFor(MARK[c.mark]);
  const urlAfter = await ev(`window.location.hash`);
  await open(c.b);
  const fresh = await waitFor(MARK[c.mark]);

  if (!before) {
    const diag = await ev(`JSON.stringify({ canvas: !!document.querySelector('canvas'), h3: [...document.querySelectorAll('h3')].map((h) => h.outerHTML.slice(0, 160)) })`);
    console.error(`… تشخيص ${c.name}: ${diag}`);
    failures.push(`${c.name}: الحالة الأولى لم تُرسم من ${c.a}`);
  }
  if (!fresh) failures.push(`${c.name}: الحالة الثانية لم تُرسم من ${c.b}`);
  if (before && fresh && before === fresh) failures.push(`${c.name}: الحالتان متطابقتان — الحالة لا تفرّق بين الرابطين، فالقياس لا يقيس شيئًا`);
  if (afterSwitch !== fresh) failures.push(`${c.name}: بعد تبديل الرابط داخل الصفحة بقيت «${String(afterSwitch).slice(0, 60)}» والفتح الجديد يعطي «${String(fresh).slice(0, 60)}»`);
  const sameUrl = decodeURIComponent(String(urlAfter)) === decodeURIComponent(c.b);
  if (!sameUrl) failures.push(`${c.name}: الرابط بعد التبديل «${urlAfter}» لا «${c.b}»`);
  lines.push(`${c.name}: «${String(fresh).slice(0, 40)}» — التبديل داخل الصفحة يطابق الفتح الجديد`);
}

// الاتجاه المعاكس: الاختيار داخل اللوحة يصل إلى الرابط.
// لماذا: طول الحصة يُقرأ من الرابط (p=)، وكان الزرّ يغيّر اللوحة وحدها. فمن
// اختار 50 وطبع، ثم حدّث الصفحة أو أرسل الرابط لزميل، حصل على 45 والورقة
// المطبوعة تقول 50. وهذا عكس ما تقيسه الحالات أعلاه: هناك الرابط يقود الشاشة،
// وهنا الشاشة يجب أن تقود الرابط، وإلا فالحالة التي لا يعرفها الرابط تُفقد.
// والإثبات: ROUTE_WRITE_PLANT=1 يعيد الرابط بعد النقر، فيجب أن يُقرأ إخفاقًا.
let writeChecked = 0;
for (const [start, wantMis] of [["#/plan/quake", false], ["#/plan/quake?m=2", true]]) {
  await open(start);
  await waitFor(`!!document.querySelector('.plan-panel')`);
  const clicked = await clickChip(50);
  if (!clicked) { failures.push(`الاختيار في ${start}: زرّ «حصة 50 دقيقة» غير موجود`); continue; }
  await sleep(700);
  if (WRITE_PLANT) await ev(`history.replaceState(null, "", ${JSON.stringify(start)})`);
  const after = (await ev(PLAN_MARK)) || {};
  const hash = String(after.hash || "");
  if (!/(?:^|[?&])p=50(?:&|$)/.test(hash)) failures.push(`الاختيار في ${start}: الرابط بعد النقر «${hash}» ولا يحمل p=50`);
  if (wantMis && !/(?:^|[?&])m=2(?:&|$)/.test(hash)) failures.push(`الاختيار في ${start}: الرابط بعد النقر «${hash}» فقد m=2`);
  await open(hash || start);
  const reloaded = (await waitFor(PLAN_MARK)) || {};
  if (reloaded.pressed !== "50") failures.push(`إعادة تحميل ${hash}: الزرّ المضغوط «${reloaded.pressed}» لا 50 — الاختيار لم ينجُ من التحديث`);
  if (reloaded.sum !== "50 دقيقة") failures.push(`إعادة تحميل ${hash}: المدّة المعروضة «${reloaded.sum}» لا «50 دقيقة»`);
  if (reloaded.pressed === "50" && reloaded.sum === "50 دقيقة" && /p=50/.test(hash)) {
    writeChecked++;
    lines.push(`الاختيار يكتب الرابط: ${start} ← ${hash} — وبعد إعادة التحميل 50 دقيقة`);
  }
}

// الصفائح: الطريق بلا فأرة يصل إلى الحالة نفسها التي يصل إليها النقر على الكرة.
// لماذا: اختيار الصفيحة كان Raycast على القماش وحده، فلا لوحة مفاتيح ولا قارئ
// شاشة يبلغ صفيحة. القائمة تنادي choose نفسه، فالحالة واحدة: اللوحة والرابط
// والوسم. وما يُقاس هنا: نصّ الزرّ = نصّ اللوحة حرفًا بحرف، والرابط يقول الصفيحة
// نفسها في الطريقين، ونقر القماش يصل إلى ما يصل إليه الزرّ.
// والإثبات: PLATES_PANEL_PLANT=1 يغيّر كلمة في نصّ اللوحة، فيجب أن يُقرأ إخفاقًا.
let platesChecked = 0;
const platesFailBefore = failures.length;
{
  const PANEL = `(document.querySelector('[data-selected-plate]') || {}).innerText || ''`;
  await open("#/plates");
  await waitFor(`!!document.querySelector('[data-plate-select]')`);
  const ids = await ev(`[...document.querySelectorAll('[data-plate-select] option[data-plate-id]')].map((o) => o.dataset.plateId)`);
  if (!Array.isArray(ids) || ids.length < 3) failures.push(`اختيار الصفيحة: قرأت ${Array.isArray(ids) ? ids.length : "لا"} خيارًا — القائمة غائبة أو ناقصة`);
  const pickFromSelect = (id) => ev(`(() => { const s = document.querySelector('[data-plate-select]'); if (!s) return ""; const o = s.querySelector('option[data-plate-id="${id}"]'); if (!o) return ""; s.value = "${id}"; s.dispatchEvent(new Event("change", { bubbles: true })); return o.textContent.trim(); })()`);
  for (const idx of [0, 3]) {
    const id = ids && ids[idx];
    if (!id) continue;
    const label = await pickFromSelect(id);
    await sleep(700);
    const panel = await ev(PANEL);
    const hash = await ev(`location.hash`);
    if (!label) { failures.push(`اختيار الصفيحة: الخيار ${id} غير موجود`); continue; }
    if (panel !== label) failures.push(`الصفائح: الخيار يقول «${label}» واللوحة تقول «${panel}» — نسختان افترقتا`);
    if (!hash.includes(`p=${id}`)) failures.push(`الصفائح: الرابط بعد الاختيار «${hash}» ولا يحمل p=${id}`);
    platesChecked++;
  }
  // الطريق الآخر: نقر على القماش عند مرساة صفيحة أخرى
  const anchor = await ev(`(() => { try { const a = window.__plateAnchors ? window.__plateAnchors() : []; const t = a.find((x) => x && x.facing && x.p && x.p.id !== ${JSON.stringify(ids && ids[0] || "")}); return t ? JSON.stringify({ id: t.p.id, name: t.p.name, x: t.x, y: t.y }) : ""; } catch { return ""; } })()`);
  if (!anchor) failures.push("الصفائح: لم أقرأ مراسي الصفائح من الصفحة — لا أقيس طريق القماش");
  else {
    const a = JSON.parse(anchor);
    const box = JSON.parse(await ev(`(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); return JSON.stringify({ x: r.x, y: r.y }); })()`));
    for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x: box.x + a.x, y: box.y + a.y, button: "left", clickCount: 1 });
    await sleep(800);
    const panel = await ev(PANEL);
    const hash = await ev(`location.hash`);
    if (panel !== a.name) failures.push(`الصفائح: نقر القماش أعطى «${panel}» والمرساة تقول «${a.name}»`);
    if (!hash.includes(`p=${a.id}`)) failures.push(`الصفائح: نقر القماش ترك الرابط «${hash}» ولا يحمل p=${a.id}`);
    if (panel === a.name && hash.includes(`p=${a.id}`)) platesChecked++;
  }
  // سطر نجاح لا يُطبع إذا أخفق شيء في هذا القسم: نجاح بجانب إخفاق يقرأ «مرّ»
  if (platesChecked && failures.length === platesFailBefore) lines.push(`الصفائح: ${platesChecked} اختيارًا — القائمة واللوحة والرابط والقماش إلى الحالة نفسها`);
// الحالة الفارغة لا تأمر بما لا يفعله الجميع: صار للصفيحة قائمة، وللطبقة أزرار
// في غرفة التحكم، والنقر على القماش ليس الطريق الوحيد ولا طريق من يستعمل المفتاح.
// الجملتان كانتا تقولان «انقر» في المنطقة الحيّة (شوهدتا حمراوين قبل التغيير).
{
  const before = failures.length;
  let clean = 0;
  for (const r of ["#/plates", "#/layers"]) {
    await open(r);
    const live = await ev(`(() => { const m = document.querySelector('main'); const el = [...m.querySelectorAll('[role=status],[aria-live]')].map((e) => e.innerText.replace(/\\s+/g, " ").trim()).filter(Boolean); return el[0] || ""; })()`);
    if (!live) failures.push(`الحالة الفارغة ${r}: لا منطقة حيّة تنطق الحالة قبل الاختيار`);
    else if (String(live).includes("انقر")) failures.push(`الحالة الفارغة ${r}: المنطقة الحيّة تأمر بالنقر «${String(live).slice(0, 60)}» — وللقائمة أو الأزرار طريق آخر`);
    else clean++;
  }
  if (clean === 2 && failures.length === before) lines.push("الحالة الفارغة: المنطقة الحيّة على #/plates و#/layers تنطق الحالة بلا أمر بنقر");
}
}

// اختيار الطبقة: المنطقة الحيّة تنطق ما رسمته اللوحة، بلا وحدة مكرّرة.
// لماذا: نصّ sr-only على #/layers كان يقول «العمق 660 – 2890 كم كم» لأن depthKm
// يحمل «كم» والقالب أضافها ثانية. لا عين تراه، وقارئ الشاشة يقرأه مرتين.
// وما يُقاس: بعد نقر زرّ طبقة، المنطقة الحيّة تحمل اسم الطبقة و«layer=» في
// الرابط، ولا تحمل وحدة مكرّرة.
let layerChecked = 0;
{
  const DOUBLED = /(كم|°م|غيغاباسكال|سم\/سنة)\s+\1/;
  await open("#/layers");
  await waitFor(`document.querySelectorAll('button [data-legend-layer]').length >= 3`);
  const clicked = await ev(`(() => { const b = [...document.querySelectorAll('button')].filter((x) => x.offsetParent !== null && x.querySelector('[data-legend-layer]'))[2]; if (!b) return ""; b.click(); return b.innerText.replace(/\\s+/g, " ").trim(); })()`);
  await sleep(800);
  const live = await ev(`(() => { const m = document.querySelector('main'); const el = [...m.querySelectorAll('[role=status],[aria-live]')].map((e) => e.innerText.replace(/\\s+/g, " ").trim()).filter(Boolean); return el[0] || ""; })()`);
  const hash = await ev(`location.hash`);
  const panel = await ev(`(document.querySelector('[data-selected-layer]') || {}).innerText || ''`);
  if (!clicked) failures.push("اختيار الطبقة: زرّ الطبقة الثالث غير موجود");
  else {
    if (!live.includes(panel)) failures.push(`اختيار الطبقة: المنطقة الحيّة «${live.slice(0, 70)}» لا تحمل اسم الطبقة «${panel}»`);
    const m = String(live).match(DOUBLED);
    if (m) failures.push(`اختيار الطبقة: المنطقة الحيّة تقول «${m[0]}» — الوحدة مرتين في «${live.slice(0, 90)}»`);
    if (!hash.includes("layer=")) failures.push(`اختيار الطبقة: الرابط «${hash}» لا يحمل layer=`);
    if (!m && live.includes(panel) && hash.includes("layer=")) { layerChecked++; lines.push(`الطبقة: «${panel}» — المنطقة الحيّة تنطقها بلا وحدة مكرّرة، والرابط ${hash}`); }
  }
}

console.log(lines.join("\n"));
if (failures.length) { for (const f of failures) console.error("✗ " + f); done(1); }
// العدد من البيانات لا من ثابت: تشغيل صفحة واحدة لا يقول «خمس»
console.log(`✓ حالة الرابط: ${lines.length} صفحات مقيسة، وكل واحدة تتبع رابطها بعد التركيب، و${writeChecked} اختيارًا في لوحة الخطة يكتب رابطه وينجو من إعادة التحميل، واختيار الصفائح من الزرّ ومن القماش إلى الحالة نفسها`);
done(0);
