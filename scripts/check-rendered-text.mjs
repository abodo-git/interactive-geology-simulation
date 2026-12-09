// حراسة النصّ المرسوم: لا يُرسم في الصفحة ما ليس نصًّا بشريًا.
//
// السبب: على #/quake كانت منطقة حيّة (aria-live) تنطق
// «الشدة المقدرة [object Object] على مقياس ميركالي» لأنّ قالبًا أدخل الكائن
// كلّه بدل خاصيّته. الحبر مقصوص (sr-only)، فبوّابة التباين والتخطيط لا ترى
// شيئًا؛ والنصّ نصّ حقيقي، فبوّابة النسخ وقائمة الكلمات ترى جملة سليمة. القارئ
// الوحيد الذي يلقاه هو قارئ الشاشة. لا بوّابة كانت تستطيع الإمساك به.
//
// ما يُفحص: ثلاث طبقات من النصّ في كل مسار، لا عيّنة منها:
//   مرسوم    — innerText داخل main، أي ما يُرى.
//   sr-only  — ما يُنطق ولا يُرى، وهو موضع العلّة.
//   حيّ      — عناصر [aria-live]، أي ما يُعلَن عند تغيّره.
// والفحص يطبع ما غطّاه في كل تشغيل، لأنّ نجاحًا لا يقول أيّ نصّ نظر إليه ليس
// دليلًا على أنّه نظر إلى الموضع الذي وقعت فيه العلّة.
//
// الغرس: RENDERED_PLANT=1 يحقن «[object Object]» في منطقة حيّة، ويجب أن يخرج
// الفحص أحمر. غرسٌ لا يُكشف يعني فحصًا لا يكشف.
//
// الاستعمال: node scripts/check-rendered-text.mjs [route ...]
//            RENDERED_PLANT=1 node scripts/check-rendered-text.mjs quake
import "./lib/self-wrap.mjs";
import { closeTree } from "./lib/chrome-lifecycle.mjs";
import { spawn, execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { earthLayers, plates, quakeMaxMw, volcanoVeiMax } from "../src/data/content.ts";

const ROUTES_ALL = ["home", "layers", "volcano", "quake", "plates", "waves", "rock", "time", "quiz", "glossary", "history", "safety"];
const pick = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const routes = pick.length ? pick : ROUTES_ALL;
// مصطلحات: اسم الشيء يجب أن يكون اسمه. مختبر الموجات يرسم دوائر حول محطات
// على السطح، فتقاطعها نقطة على السطح = المركز السطحي، لا البؤرة (وهي في
// الموسوعة «النقطة داخل باطن الأرض»). عُدّل في 366b090 بعد أن قرأته القراءة،
// وهذه القاعدة تمنع رجوعه. مُقيَّدة بالمسار: مختبر الزلازل يقول «عمق البؤرة»
// عن عمق صحيح، فمنع الكلمة في التطبيق كلّه كان سيمنع جملة سليمة.
const TERMS = [{ route: "waves", bad: "البؤرة", why: "تقاطع الدوائر على السطح يعطي المركز السطحي لا البؤرة" }];

// أرقام الرئيسية: أربع بطاقات إحصاء تُرسم من البيانات نفسها (لا حرفيًّا)، وهذه
// القاعدة تمنع أن يعود أحدها رقمًا مكتوبًا بيده فيخالف المصدر بصمت. تُقرأ من
// النصّ المرسوم داخل البطاقة، لا من الثابت الذي بُنيت منه.
const STATS = {
  layers: String(earthLayers.length),
  mw: String(quakeMaxMw),
  plates: String(plates.length),
  vei: String(volcanoVeiMax),
};
const PLANT = process.env.RENDERED_PLANT || "";

// ما لا يجوز أن يُرسم. الأربعة الأولى رصدت فعلًا، والبقية نفس العلّة بلغة أخرى.
const TOKENS = ["[object Object]", "undefined", "NaN", "null", "None", "True", "False", "{{", "}}", "%s", "${", "&amp;", "&#"];
// كلمة لاتينية صغيرة داخل جملة عربية: تُمسك ما لا تُمسكه قائمة أعلاه (معرّف
// شارد، مفتاح ترجمة لم يُترجم، اسم خاصية). تُستثنى وحدات القياس لأنّها لاتينية
// بحقّ في نصّ عربي.
const ALLOW_LATIN = new Set(["km", "kg", "cm", "mm", "ms", "g", "m", "s", "pa"]);
const LATIN = /\b[a-z]{2,}\b/g;
// نقطتان أو فاصلة أو فاصلة منقوطة يلتصق بها حرف (عربي أو لاتيني) بلا فراغ.
const WELD = /[:،؛](?=[\u0621-\u064Aa-zA-Z])/g;
// ترميز أسّي مرسوم: «0.0e+0 g». صحيح حسابيًا ولا يُقرأ، ووقع فعلًا في لوحة
// الزلازل قبل أوّل هزة. الصياغة للعرض لا تُخرج أسًّا.
const EXPO = /\d(?:\.\d+)?[eE][+-]?\d/g;

const PORT_WEB = 5500 + Math.floor(Math.random() * 200);
const BASE = `http://127.0.0.1:${PORT_WEB}/`;
const PORT = 9100 + Math.floor(Math.random() * 90);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const server = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PORT_WEB), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
const stop = () => { try { closeTree(server); } catch { /* انتهى */ } };
process.on("exit", stop);
for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => { console.error(`\n✗ قُتل الفحص بـ${sig} قبل أن يكمل — لا يُعدّ ناجحًا`); process.exit(1); });

const fatal = (m) => { console.error("✗ " + m); process.exit(1); };
const chrome = ["google-chrome", "google-chrome-stable", "chromium"].find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
if (!chrome) fatal("لا Chrome لفحص النصّ المرسوم");
for (let i = 0; i < 200; i++) {
  try { const r = await fetch(BASE); if (r.ok) break; } catch { /* لم يجهز */ }
  await sleep(300);
}
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cdp-rendered-${process.pid}`, "about:blank"], { stdio: "ignore" });
process.on("exit", () => { try { closeTree(proc); } catch { /* انتهى */ } });
let page = null;
for (let i = 0; i < 200 && !page; i++) {
  try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page"); } catch { /* */ }
  if (!page) await sleep(250);
}
if (!page) fatal("لم يفتح Chrome منفذ التصحيح");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map();
ws.onmessage = (m) => { const msg = JSON.parse(m.data); if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); } };
const send = (method, params = {}) => new Promise((res, rej) => { const mid = ++id; const timer = setTimeout(() => rej(new Error("CDP timeout: " + method)), 15000); pending.set(mid, (msg) => { clearTimeout(timer); res(msg); }); ws.send(JSON.stringify({ id: mid, method, params })); });
const evaluate = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
await send("Page.enable"); await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1120, height: 900, deviceScaleFactor: 1, mobile: false });

const collect = () => {
  const main = document.querySelector("main") || document.body;
  const txt = (el) => (el.innerText || el.textContent || "").trim();
  const sr = [...document.querySelectorAll(".sr-only")].map(txt).filter(Boolean);
  const live = [...document.querySelectorAll("[aria-live]")].map(txt).filter(Boolean);
  return { drawn: main.innerText || "", sr, live };
};

const hits = [];
// وحدة مكرّرة: القيمة صحيحة والوحدة تُطبع مرتين، فيُقرأ «660 – 2890 كم كم».
// وُجدت في نصّ حيّ (sr-only) على #/layers: depthKm يحمل «كم» والقالب أضافها.
const DOUBLED_UNIT = /(كم|°م|غيغاباسكال|سم\/سنة)(\s+)\1/g;

// العنوان والوصف: كل مسار يوصف بنفسه.
// لماذا: وسم الوصف كان واحدًا في index.html لكل الرابط، يسمّي الطبقات والزلازل
// والبراكين والصفائح والاختبار والموسوعة والسلامة، ولا يسمّي الموجات والصخور
// والزمن والكوارث — فلا يصف الصفحة التي فُتحت. والعنوان كان يتبع المسار وحده.
// ما يُقاس هنا: وصف كل مسار مكتوب من كلمات صفحته، ويسمّي اسم صفحته، ولا يشارك
// مسارًا آخر وصفه، ووصف الرئيسية هو نفسه المكتوب في index.html (نسختان تفترقان
// بصمت)، والتطبيق يضعه فعلًا في الوسم عند فتح المسار.
// الغرس: RENDERED_PLANT=metadesc يكتب وصف الرئيسية على صفحة الطبقات.
const NAV_SRC = readFileSync(new URL("../src/nav.ts", import.meta.url), "utf8");
const NAV_ITEMS = [...NAV_SRC.matchAll(/id: "([a-z]+)"[\s\S]*?title: "([^"]+)", desc: "([^"]+)"/g)]
  .map((m) => ({ id: m[1], title: m[2], desc: m[3] }));
const HTML_DESC = (readFileSync(new URL("../index.html", import.meta.url), "utf8").match(/<meta name="description" content="([^"]+)"/) || [])[1] || "";
const nameOf = (title) => title.split(/ [|—] /)[0];
const DESC_BY_ID = new Map(NAV_ITEMS.map((n) => [n.id, n.desc]));
const TITLE_BY_ID = new Map(NAV_ITEMS.map((n) => [n.id, n.title]));
if (NAV_ITEMS.length !== ROUTES_ALL.length) hits.push(`nav.ts: قرأت ${NAV_ITEMS.length} وصفًا لـ${ROUTES_ALL.length} مسارًا — لا أقيس ما لم أقرأه`);
for (const id of ROUTES_ALL) {
  const d = DESC_BY_ID.get(id), t = TITLE_BY_ID.get(id);
  if (!d) { hits.push(`nav.ts: لا وصف للمسار ${id}`); continue; }
  if (!t) { hits.push(`nav.ts: لا عنوان للمسار ${id}`); continue; }
  if (!d.includes(nameOf(t))) hits.push(`nav.ts: وصف ${id} لا يسمّي صفحته «${nameOf(t)}»`);
  if (d.length < 60) hits.push(`nav.ts: وصف ${id} ${d.length} محرفًا — أقصر من سطر يصف صفحة`);
  if (d.length > 200) hits.push(`nav.ts: وصف ${id} ${d.length} محرفًا — أطول من سطر`);
}
const dupDescs = [...DESC_BY_ID.entries()];
for (let i = 0; i < dupDescs.length; i++) for (let j = i + 1; j < dupDescs.length; j++) {
  if (dupDescs[i][1] === dupDescs[j][1]) hits.push(`nav.ts: ${dupDescs[i][0]} و${dupDescs[j][0]} يشتركان في الوصف نفسه — وصف مشترك لا يصف واحدًا منهما`);
}
if (DESC_BY_ID.get("home") !== HTML_DESC) hits.push("index.html: وصف الرئيسية المكتوب في الوسم ليس وصفها في nav.ts — نسختان تفترقان بصمت");
let descChecked = 0;
const scan = (route, cls, s) => {
  for (const t of TOKENS) {
    let at = s.indexOf(t);
    while (at >= 0) {
      hits.push(`${route} [${cls}]: «${t}» في «…${s.slice(Math.max(0, at - 40), at + t.length + 40).replace(/\s+/g, " ")}…»`);
      at = s.indexOf(t, at + t.length);
    }
  }
  // نصّ صحيح مرسومًا وخطأ مقروءًا: نقطتان أو فاصلة عربية يلتصق بهما حرف، فيقرأ
  // القارئ «الشرح العلمي:الصفيحتان» جملةً واحدة. الفراغ في التخطيط لا يُنطق.
  for (const m of s.matchAll(WELD)) {
    const at = m.index;
    hits.push(`${route} [${cls}]: «${m[0]}» ملتصقة في «…${s.slice(Math.max(0, at - 40), at + 40).replace(/\s+/g, " ")}…»`);
  }
  for (const m of s.matchAll(EXPO)) {
    const at = m.index;
    hits.push(`${route} [${cls}]: ترميز أسّي «${m[0]}» في «…${s.slice(Math.max(0, at - 40), at + m[0].length + 40).replace(/\s+/g, " ")}…»`);
  }
  // أرقام هندية مرسومة: التطبيق يكتب الأرقام غربية في كل مكان، وcheck:numerals
  // يفحص الملفات لا ما يُنسَّق وقت العرض. تاريخ الورقة المطبوعة كان يُكتب بأرقام
  // هندية بجانب «14 سؤالاً» في الورقة نفسها، ولا بوابة ملفات ترى ذلك.
  // (النطاق هنا مكتوب بشرطة مائلة، لا بالمحارف نفسها، وإلا أوقفت check:numerals
  // هذا الملف — وهو ما حدث فعلًا في 01b7175.)
  for (const m of s.matchAll(/[\u0660-\u0669\u06F0-\u06F9]+/g)) {
    const at = m.index;
    hits.push(`${route} [${cls}]: رقم هندي «${m[0]}» في «…${s.slice(Math.max(0, at - 40), at + m[0].length + 40).replace(/\s+/g, " ")}…»`);
  }
  for (const m of s.matchAll(LATIN)) {
    if (ALLOW_LATIN.has(m[0])) continue;
    const at = m.index;
    hits.push(`${route} [${cls}]: كلمة لاتينية «${m[0]}» في «…${s.slice(Math.max(0, at - 40), at + m[0].length + 40).replace(/\s+/g, " ")}…»`);
  }
};

let drawnChars = 0, srEls = 0, liveEls = 0;
for (const route of routes) {
  await send("Page.navigate", { url: "about:blank" });
  await send("Page.navigate", { url: `${BASE}#/${route}` });
  await sleep(1400);
  if (PLANT === "indic") {
    await evaluate(`(() => {
      const main = document.querySelector('main') || document.body;
      const p = document.createElement('p');
      p.textContent = 'التاريخ: ' + String.fromCharCode(0x668) + ' ديسمبر ' + [0x662, 0x660, 0x662, 0x666].map((c) => String.fromCharCode(c)).join('');
      main.append(p);
      return true;
    })()`);
    await sleep(200);
  } else if (PLANT === "tiles" && route === "home") {
    await evaluate(`(() => {
      const el = document.querySelector('[data-stat="mw"]');
      if (el) el.textContent = '8.5';
      return !!el;
    })()`);
    await sleep(200);
  } else if (PLANT === "epicenter" && route === "waves") {
    await evaluate(`(() => {
      const main = document.querySelector('main') || document.body;
      const p = document.createElement('p');
      p.textContent = 'حُدد موقع البؤرة بتقاطع دوائر المحطات الثلاث';
      main.append(p);
      return true;
    })()`);
    await sleep(200);
  } else if (PLANT === "expo") {
    await evaluate(`(() => {
      const main = document.querySelector('main') || document.body;
      const p = document.createElement('p');
      p.textContent = 'التسارع الأرضي PGA الآن 0.0e+0 g';
      main.append(p);
      return true;
    })()`);
    await sleep(200);
  } else if (PLANT === "metadesc" && route === "layers") {
    await evaluate(`(() => { const t = document.querySelector('meta[name="description"]'); if (t) t.setAttribute('content', ${JSON.stringify(HTML_DESC)}); return !!t; })()`);
    await sleep(200);
  } else if (PLANT) {
    await evaluate(`(() => {
      let el = document.querySelector('[aria-live]');
      if (!el) { el = document.createElement('p'); el.setAttribute('aria-live','polite'); document.body.append(el); }
      el.textContent = 'الشدة المقدرة [object Object] على مقياس ميركالي:قوي';
      return true;
    })()`);
    await sleep(200);
  }
  const got = await evaluate(`(${collect.toString()})()`);
  if (!got) fatal(`لم يُقرأ نصّ ${route}`);
  drawnChars += got.drawn.length;
  srEls += got.sr.length;
  liveEls += got.live.length;
  for (const [cls, list] of [["مرسوم", [got.drawn]], ["sr-only", got.sr], ["حيّ", got.live]]) {
    for (const txt of list) {
      for (const m of String(txt).matchAll(DOUBLED_UNIT)) {
        hits.push(`${route} [${cls}]: وحدة مكرّرة «${m[0]}» — الوحدة تُطبع مرتين`);
      }
    }
  }
  scan(route, "مرسوم", got.drawn);
  for (const s of got.sr) scan(route, "sr-only", s);
  for (const s of got.live) scan(route, "حيّ", s);
  {
    const seenTitle = await evaluate(`document.title`);
    const seenDesc = await evaluate(`(document.querySelector('meta[name="description"]') || {}).content || ""`);
    const wantTitle = TITLE_BY_ID.get(route), wantDesc = DESC_BY_ID.get(route);
    if (wantDesc) {
      if (seenDesc !== wantDesc) hits.push(`${route}: الوصف المرسوم «${String(seenDesc).slice(0, 60)}» ليس وصف المسار «${String(wantDesc).slice(0, 60)}»`);
      else descChecked++;
    }
    if (wantTitle && seenTitle !== wantTitle) hits.push(`${route}: العنوان المرسوم «${seenTitle}» ليس «${wantTitle}»`);
  }
  if (route === "home") {
    const tiles = await evaluate(`(() => JSON.stringify([...document.querySelectorAll('[data-stat]')].map((e) => [e.dataset.stat, (e.textContent || "").trim()])))()`);
    for (const [k, v] of JSON.parse(tiles || "[]")) {
      if (!(k in STATS)) { hits.push(`home: بطاقة إحصاء بلا مقابل في البيانات «${k}»`); continue; }
      if (v !== STATS[k]) hits.push(`home: بطاقة «${k}» ترسم ${v} والبيانات تقول ${STATS[k]}`);
    }
    const seen = new Set(JSON.parse(tiles || "[]").map(([k]) => k));
    for (const k of Object.keys(STATS)) if (!seen.has(k)) hits.push(`home: بطاقة «${k}» غابت من الصفحة`);
  }
  for (const t of TERMS) {
    if (t.route !== route) continue;
    // المرسوم نصّ واحد، والحيّ/sr-only مصفوفات: التكرار على نصّ يمرّ محرفًا
    // محرفًا فلا يجد شيئًا — وقعت فعلًا فمرّ الغرس أخضر بلا إصابة.
    for (const [cls, list] of [["مرسوم", [got.drawn]], ["sr-only", got.sr], ["حيّ", got.live]]) {
      for (const s of list) {
        const at = s.indexOf(t.bad);
        if (at < 0) continue;
        hits.push(`${route} [${cls}]: «${t.bad}» — ${t.why} — في «…${s.slice(Math.max(0, at - 40), at + t.bad.length + 40).replace(/\s+/g, " ")}…»`);
      }
    }
  }
}

console.log(`غطّى الفحص ${routes.length} مسارًا: مرسوم ${drawnChars} محرفًا · sr-only ${srEls} عنصرًا · مناطق حيّة ${liveEls} عنصرًا`);
console.log(`  الرموز المفحوصة: ${TOKENS.join(" · ")} · وكلمة لاتينية صغيرة داخل نصّ عربي (باستثناء ${[...ALLOW_LATIN].join("، ")}) · ونقطة أو فاصلة ملتصقة بحرف · وترميز أسّي (0.0e+0)`);

if (PLANT) {
  // غرسان في نصّ واحد: كائن مُسلسَل، ونقطتان ملتصقتان بحرف. كل صنف على حدة،
  // لأنّ غرسًا واحدًا لا يُثبت أنّ القاعدة الثانية تعمل.
  if (PLANT === "indic") {
    const indicHits = hits.filter((h) => h.includes("رقم هندي"));
    if (!indicHits.length) fatal("غرس الأرقام الهندية لم يُكشف — حُقن تاريخ بأرقام هندية والفحص مرّ أخضر");
    console.log(`✓ الغرس كُشف: ${indicHits.length} إصابة لرقم هندي مرسوم`);
    process.exit(0);
  }
  if (PLANT === "tiles") {
    const tileHits = hits.filter((h) => h.includes("بطاقة «mw»"));
    if (!tileHits.length) fatal("غرس البطاقات لم يُكشف — كُتب 8.5 في بطاقة Mw والبيانات 9.5 والفحص مرّ أخضر");
    console.log(`✓ الغرس كُشف: ${tileHits[0]}`);
    process.exit(0);
  }
  if (PLANT === "epicenter") {
    const termHits = hits.filter((h) => h.includes("«البؤرة»"));
    if (!termHits.length) fatal("غرس المصطلح لم يُكشف — حُقن «موقع البؤرة» في صفحة الموجات والفحص مرّ أخضر");
    console.log(`✓ الغرس كُشف: ${termHits.length} إصابة لمصطلح «البؤرة» في مسار الموجات`);
    process.exit(0);
  }
  if (PLANT === "metadesc") {
    const descHits = hits.filter((h) => h.includes("الوصف المرسوم"));
    if (!descHits.length) fatal("غرس الوصف لم يُكشف — كُتب وصف الرئيسية على صفحة الطبقات والفحص مرّ أخضر");
    console.log(`✓ الغرس كُشف: ${descHits[0]}`);
    process.exit(0);
  }
  if (PLANT === "expo") {
    const expoHits = hits.filter((h) => h.includes("ترميز أسّي"));
    if (!expoHits.length) fatal("غرس الترميز الأسّي لم يُكشف — حُقن «0.0e+0 g» في الصفحة والفحص مرّ أخضر");
    console.log(`✓ الغرس كُشف: ${expoHits.length} إصابة للترميز الأسّي`);
    process.exit(0);
  }
  const objHits = hits.filter((h) => h.includes("[object Object]"));
  const weldHits = hits.filter((h) => h.includes("ملتصقة"));
  if (!objHits.length) fatal("الغرس الأول لم يُكشف — «[object Object]» حُقن في منطقة حيّة والفحص مرّ أخضر");
  if (!weldHits.length) fatal("الغرس الثاني لم يُكشف — «ميركالي:قوي» حُقن والفحص مرّ أخضر، فقاعدة الالتصاق لا تعمل");
  console.log(`✓ الغرس كُشف: ${objHits.length} إصابة للكائن المُسلسَل و${weldHits.length} للنقطة الملتصقة — الفحص يميّز الصنفين`);
  process.exit(0);
}

if (hits.length) {
  console.error(`\n✗ ${hits.length} نصًّا لا يجوز أن يُرسم:`);
  for (const h of hits.slice(0, 40)) console.error("  ✗ " + h);
  if (hits.length > 40) console.error(`  … و${hits.length - 40} أخرى`);
  process.exit(1);
}
console.log("✓ النصّ المرسوم: لا كائن مُسلسَل، ولا قيمة غير معرَّفة، ولا قالب لم يُنفَّذ، ولا كلمة لاتينية شاردة، ولا نقطة ملتصقة بحرف، ولا وحدة مكرّرة بعد قيمتها");
console.log(`✓ العنوان والوصف: ${descChecked} مسارًا يحمل وصفه من nav.ts في الوسم، ووصف الرئيسية هو نفسه في index.html وnav.ts، ولا وصفين متطابقين (${NAV_ITEMS.length} وصفًا، من 60 إلى 200 محرفًا، كلٌّ يسمّي صفحته)`);
process.exit(0);
