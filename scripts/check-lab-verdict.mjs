// حراسة الجملة التي يقرأها الطالب في مختبر الطبقات:
// الأرقام في الجملة المنقوشة في الصفحة تُقرأ من الـDOM وتُقارن بإعادة حساب من بيانات الحلقة نفسها
// (data-stations على الـSVG)، لا من المتغيّر الذي بنى الجملة — وإلا افترقت الجملة عن الشكل بصمت.
import "./lib/self-wrap.mjs";
import { closeTree } from "./lib/chrome-lifecycle.mjs";
import { spawn, execFileSync } from "node:child_process";

const PORT_WEB = 4700 + Math.floor(Math.random() * 300);
const BASE = `http://127.0.0.1:${PORT_WEB}/`;
const PORT = 9341 + Math.floor(Math.random() * 300); // منفذ ثابت كان يصل بمتصفّح ميّت من تشغيل سابق
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const server = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PORT_WEB), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
const stop = () => { try { closeTree(server); } catch { /* انتهى */ } };
process.on("exit", stop);
const failures = [];
const fail = (m) => { failures.push(m); };

const chrome = ["google-chrome", "google-chrome-stable", "chromium"]
  .find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
if (!chrome) fail("لا Chrome لقراءة الصفحة");

for (let i = 0; i < 200; i++) {
  try { const r = await fetch(BASE); if (r.ok) break; } catch { /* لم يجهز */ }
  await sleep(300);
}
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`,
  `--user-data-dir=/tmp/cdp-verdict-${process.pid}`, "about:blank"], { stdio: "ignore" });
process.on("exit", () => { try { closeTree(proc); } catch { /* انتهى */ } });

let page = null;
for (let i = 0; i < 40 && !page; i++) {
  try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page"); } catch { /* */ }
  if (!page) await sleep(250);
}
if (!page) fail("لم يفتح Chrome منفذ التصحيح");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map();
ws.onmessage = (m) => { const msg = JSON.parse(m.data); if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); } };
const send = (method, params = {}) => new Promise((res) => { const mid = ++id; pending.set(mid, res); ws.send(JSON.stringify({ id: mid, method, params })); });
const evaluate = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
await send("Page.enable"); await send("Runtime.enable");

const clickText = async (t) => evaluate(`(() => {
  const b = [...document.querySelectorAll("button")].find((x) => x.textContent.trim() === ${JSON.stringify(t)});
  if (!b) return false; b.click(); return true;
})()`);

const read = async () => evaluate(`(() => {
  const svg = document.querySelector('[data-testid="lab-stations"]');
  const verdict = document.querySelector('[data-testid="lab-verdict"]');
  const ask = document.querySelector('[data-testid="lab-ask"]');
  return {
    stations: svg ? JSON.parse(svg.getAttribute("data-stations")) : null,
    verdict: verdict ? verdict.textContent.replace(/\\s+/g, " ").trim() : "",
    ask: ask ? ask.textContent.replace(/\\s+/g, " ").trim() : "",
  };
})()`);

const check = async (label, expectDiffer) => {
  const { stations, verdict, ask } = await read();
  if (!stations) fail(`${label}: لا بيانات حلقة في الصفحة`);
  const differ = stations.filter((s) => s.model !== s.record);
  if (expectDiffer !== (differ.length > 0)) fail(`${label}: توقّعنا ${expectDiffer ? "اختلافاً" : "اتفاقاً"} والحلقة تقول ${differ.length} اختلافاً`);
  const n = differ.length, total = stations.length, first = differ[0]?.d;
  if (!verdict) fail(`${label}: لا حكم منقوش`);
  const nums = (verdict.match(/\d+/g) || []).map(Number);
  if (n > 0) {
    if (!nums.includes(n)) fail(`${label}: الحكم لا يذكر عدد المحطات المختلفة (${n}). النص: ${verdict}`);
    if (!nums.includes(total)) fail(`${label}: الحكم لا يذكر مجموع المحطات (${total})`);
    if (!nums.includes(first)) fail(`${label}: الحكم لا يذكر أول محطة مختلفة (${first}). النص: ${verdict}`);
    if (!ask.includes("مختلفان")) fail(`${label}: جملة المحطة 157 لا تقول إنهما مختلفان. النص: ${ask}`);

  } else {
    if (!nums.includes(total)) fail(`${label}: الحكم لا يذكر مجموع المحطات (${total}). النص: ${verdict}`);
    if (!ask.includes("متفقان")) fail(`${label}: جملة المحطة 157 لا تقول إنهما متفقان. النص: ${ask}`);
  }
  return { n, total, first, verdict };
};

await send("Page.navigate", { url: BASE + "#/layers" });
// المختبر يُحمَّل كسولًا: ننتظر ظهوره بدل النوم مدة ثابتة، وإلا صار الفحص
// يفشل على عدّاء بطيء لا على صفحة معطوبة.
let ready = false;
for (let i = 0; i < 100; i++) {
  ready = await evaluate(`!!document.querySelector('[data-testid="lab-stations"]') && [...document.querySelectorAll("button")].some((b) => b.textContent.trim() === "سائل")`);
  if (ready) break;
  await sleep(300);
}
if (!ready) fail("المختبر لم يظهر خلال 30 ثانية");

const CASES = [
  { label: "سائل + توقّع P", solid: false, chip: "P فقط", tone: "good" },
  { label: "صلب + توقّع P (جواب صحيح بالحظ)", solid: true, chip: "P فقط", tone: "warn" },
  { label: "سائل + توقّع P و S (نموذج صحيح وتوقّع خاطئ)", solid: false, chip: "P و S", tone: "warn" },
  { label: "صلب + توقّع لا شيء", solid: true, chip: "لا شيء", tone: "bad" },
];

const toneOf = () => evaluate(`(() => { const v = document.querySelector('[data-testid="lab-verdict"]'); return v ? v.getAttribute("data-tone") : null; })()`);

// الغرس: تحريف الجملة المنقوشة في الصفحة (ما يقرأه الطالب) بعد تشغيل أوّل
// حالة. البوّابة تُقارن الجملة بإعادة حساب من بيانات الحلقة، فيجب أن ترى
// الاختلاف. شقّ «الكرة تتبع المنزلق» لم يُغرَز.
const PLANT = process.env.VERDICT_PLANT === "text";
let planted = false;

for (const c of CASES) {
  if (!(await clickText(c.solid ? "صلب" : "سائل"))) fail(`${c.label}: لم أجد زر الحالة`);
  await sleep(150);
  if (!(await clickText(c.chip))) fail(`${c.label}: لم أجد رقاقة «${c.chip}»`);
  await sleep(150);
  if (!(await clickText("شغّل الزلزال"))) fail(`${c.label}: زر التشغيل معطّل أو مفقود`);
  await sleep(900);
  const tone = await toneOf();
  if (tone !== c.tone) fail(`${c.label}: الحكم ظهر بـ«${tone}» والمتوقّع «${c.tone}»`);
  if (PLANT && !planted) {
    planted = true;
    // React يعيد رسم الجملة بعد كل خطوة، فالتحريف مرة واحدة يُمحى قبل القراءة.
    // مراقب على الصفحة كلها يعيد التحريف ما دام غائبًا — الغرس يبقى حتى تُقرأ.
    await evaluate(`(() => {
      const fix = () => {
        const v = document.querySelector('[data-testid="lab-verdict"]');
        if (!v || v.dataset.planted === '1') return;
        v.dataset.planted = '1';
        v.textContent = v.textContent.replace(/[0-9\u0660-\u0669]+/g, '');
      };
      new MutationObserver(fix).observe(document.body, { childList: true, characterData: true, subtree: true });
      fix();
      return true;
    })()`);
  }
  const r = await check(c.label, c.solid);
  console.log(`✓ ${c.label}: ${tone} · ${r.n} اختلاف من ${r.total} محطة`);
  console.log(`  «${r.verdict.slice(0, 90)}…»`);
}
// الكرة تحت المختبر يجب أن تُبنى بأرقام المختبر نفسها — لا نموذجان في صفحة واحدة
const radii = () => evaluate(`(() => { const el = document.querySelector('[data-radii]'); return el ? JSON.parse(el.dataset.radii) : null; })()`);
const r0 = await radii();
if (!r0) fail("لا أقطار مبنية في الكرة — المشهد لم يُبنَ");
const lm0 = r0.find((x) => x.id === "lower-mantle").rInner;
const expect0 = ((6371 - 2891) * 10) / 6368;
if (Math.abs(lm0 - expect0) > 0.02) fail(`حد اللب في الكرة ${lm0} والمتوقّع ${expect0.toFixed(3)}`);

const moved = await evaluate(`(() => {
  const inp = [...document.querySelectorAll('input[type=range]')].find((i) => i.getAttribute('aria-label') === 'عمق حد اللب والوشاح');
  if (!inp) return false;
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(inp, '2750');
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  return Number(inp.value);
})()`);
if (!moved) fail("لم أجد منزلق حد اللب");
const sliderVal = Number(moved);
await sleep(900);
const r1 = await radii();
const lm1 = r1.find((x) => x.id === "lower-mantle").rInner;
const expect1 = ((6371 - sliderVal) * 10) / 6368;
if (Math.abs(lm1 - expect1) > 0.02) fail(`بعد تحريك الحد إلى ${sliderVal}: نصف القطر المبني ${lm1} والمتوقّع ${expect1.toFixed(3)}`);
if (lm1 - lm0 < 0.1) fail(`الكرة لم تتحرك مع المنزلق (${lm0} ← ${lm1})`);
console.log(`✓ الكرة تتبع المختبر: حد اللب المبني ${lm0.toFixed(3)} عند 2891 كم ← ${lm1.toFixed(3)} عند ${sliderVal} كم (نزول ${2891 - sliderVal} كم في العمق)`);

// كل الفحوص نُفِّذت حتى آخر سطر: الإخفاقات تُجمع وتُطبع معًا. توقّف الملف
// عند أول إخفاق كان يخفي بقية الفحوص، فيبقى نصف البوابة كودًا لم يُشاهد.
if (PLANT) {
  if (!failures.length) { console.error("✗ الغرس لم يُكشف — حُرِّفت الجملة المنقوشة ومرّت كل الحالات"); process.exit(1); }
  console.log(`✓ الغرس كُشف: ${failures.length} إخفاق بعد تحريف رقم في الجملة المنقوشة؛ وشقّ «الكرة تتبع المنزلق» لم يُغرَز فلم يُشهَد أحمر`);
  process.exit(0);
}
if (failures.length) {
  console.error(`\n✗ ${failures.length} إخفاق:`);
  for (const f of failures) console.error("  ✗ " + f);
  process.exit(1);
}
console.log("✓ اكتمل الملف كله بلا إخفاق");
process.exit(0);
