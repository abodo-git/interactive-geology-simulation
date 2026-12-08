// المدة: 71 ثانية على الجهاز المحلي، 71 ثانية في CI (قيست 2026-12-06). تتّسع
// لحدّ 120 ثانية للأمر الواحد، لكن مع هامش ضيّق إن زادت المسارات.
// بوابة بناء: لا عنصر يقصّ محتواه أفقيًا أو رأسيًا، ولا عنصر يخرج عن الشاشة،
// ولا تلميح عائم يغطي عنصرًا تفاعليًا — على مقاسي هاتف، لكل الصفحات.
// سُجّلت بعد أن قاس تدقيق الهاتف overflowX للصفحة وحدها فأبلغ صفرًا بينما شريط
// التنقل السفلي كان أعرض من الشاشة بعنصر سابع مقطوع، ثم بعد أن أبلغت البوابة
// نفسها خضراء على 360x640 حيث كانت لوحة التحكم تُقصّ رأسيًا فتصير رقائقها
// غير قابلة للوصول. البوابة التي تقيس محورًا واحدًا تشهد لمحور واحد.
import "./lib/self-wrap.mjs";
import { closeTree } from "./lib/chrome-lifecycle.mjs";
import { spawn, execFileSync } from "node:child_process";

// منفذ عشوائي: خادم معاينة قديم عالق على المنفذ نفسه كان يخدم بناءً سابقًا
// ويُفشل البوابة على كود سليم.
const PORT_WEB = 4300 + Math.floor(Math.random() * 400);
const BASE = process.env.OVERFLOW_BASE || `http://127.0.0.1:${PORT_WEB}/`;
const PORT = 9336;
const SIZES = [[390, 844], [360, 640]];
const ROUTES = ["home", "layers", "volcano", "quake", "plates", "waves", "rock", "time", "quiz", "glossary", "history", "safety"];

// الغرس: عنصر أعرض من الشاشة داخل الصفحة. البوّابة يجب أن تراه خارجًا عن
// الشاشة أو يمدّ المستند أفقيًا. القصّ الرأسي والتلميح المغطّي لم يُغرَزا.
const PLANT = process.env.OVERFLOW_PLANT === "wide";

// يشغّل خادم المعاينة بنفسه إن لم يُمرَّر OVERFLOW_BASE، حتى يعمل داخل npm run verify.
let server = null;
if (!process.env.OVERFLOW_BASE) {
  server = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PORT_WEB), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
}

const chrome = ["google-chrome", "google-chrome-stable", "chromium"]
  .find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
if (!chrome) { console.error("✗ لا Chrome لقياس التجاوز"); process.exit(1); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const stop = () => { try { server?.kill("SIGKILL"); } catch { /* انتهى */ } };
process.on("exit", stop);
async function waitPort() {
  for (let i = 0; i < 200; i++) {
    try { const r = await fetch(BASE); if (r.ok) return; } catch { /* لم يجهز */ }
    await sleep(300);
  }
  throw new Error(`لم يجهز ${BASE} — خادم المعاينة لم يقلع`);
}
await waitPort();

const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`,
  "--user-data-dir=/tmp/cdp-overflow", "about:blank"], { stdio: "ignore" });

async function firstPage() {
  for (let i = 0; i < 200; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const p = list.find((t) => t.type === "page");
      if (p) return p;
    } catch { /* لم يجهز */ }
    await sleep(250);
  }
  throw new Error("لم يفتح Chrome منفذ التصحيح");
}

const page = await firstPage();
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0;
const pending = new Map();
ws.onmessage = (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
};
const send = (method, params = {}) => new Promise((res) => {
  const mid = ++id; pending.set(mid, res); ws.send(JSON.stringify({ id: mid, method, params }));
});
const evaluate = async (expr) => {
  const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
  return r.result?.result?.value;
};

await send("Page.enable");
await send("Runtime.enable");
await send("Network.enable");
await send("Network.setCacheDisabled", { cacheDisabled: true });

const MEASURE = `(() => {
  const vw = window.innerWidth;
  const sel = (el) => {
    const parts = [];
    let e = el;
    while (e && e.nodeType === 1 && parts.length < 3) {
      let s = e.tagName.toLowerCase();
      const c = typeof e.className === "string" ? e.className.trim() : "";
      if (c) s += "." + c.split(/\\\\s+/).slice(0, 2).join(".");
      parts.unshift(s);
      e = e.parentElement;
    }
    return parts.join(">");
  };
  const text = (el) => (el.getAttribute("aria-label") || el.textContent || "").replace(/\\\\s+/g, " ").trim().slice(0, 28);
  const clipped = [], vclipped = [], offscreen = [], overlaps = [];
  document.querySelectorAll("*").forEach((el) => {
    const st = getComputedStyle(el);
    if (st.display === "none" || st.visibility === "hidden") return;
    // sr-only: نص مخفي عن العين عمدًا لقارئ الشاشة، وقصّه هو وظيفته
    if (el.classList.contains("sr-only")) return;
    const ox = st.overflowX, oy = st.overflowY;
    if ((ox === "auto" || ox === "scroll" || ox === "hidden") && el.scrollWidth > el.clientWidth + 1) {
      clipped.push(sel(el) + " [أفقي: قصّ " + (el.scrollWidth - el.clientWidth) + "px] " + text(el));
    }
    // رأسيًا: auto/scroll يعني محتوى يمكن الوصول إليه بالتمرير، وليس عيبًا.
    // العيب هو overflow-hidden يقصّ محتوى لا سبيل لرؤيته.
    if (oy === "hidden" && el.scrollHeight > el.clientHeight + 1) {
      vclipped.push(sel(el) + " [رأسي: قصّ " + (el.scrollHeight - el.clientHeight) + "px] " + text(el));
    }
    const r = el.getBoundingClientRect();
    if (r.width > 0 && (r.left < -1 || r.right > vw + 1)) {
      offscreen.push(sel(el) + " [" + Math.round(r.left) + ".." + Math.round(r.right) + "]");
    }
  });
  // التلميح العائم لا يجوز أن يغطي عنصرًا تفاعليًا
  // التلميحات العائمة فقط: شرائح قيمة المنزلق تحمل scene-tag أيضًا وليست تلميحًا
  const hints = [...document.querySelectorAll(".stage-hint")].filter((el) => el.getBoundingClientRect().width > 0);
  const act = [...document.querySelectorAll("button, a, input, select, textarea, [role=button]")];
  const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
  hints.forEach((h) => {
    const hr = h.getBoundingClientRect();
    act.forEach((e) => {
      const r = e.getBoundingClientRect();
      if (r.width > 0 && hit(hr, r)) overlaps.push("تلميح «" + text(h) + "» يغطي «" + text(e) + "»");
    });
  });
  return JSON.stringify({ vw, docOverflow: document.documentElement.scrollWidth - vw, clipped, vclipped, offscreen, overlaps });
})()`;

let failures = 0, checks = 0;
for (const [W, H] of SIZES) {
  for (const route of ROUTES) {
    await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 3, mobile: true, screenWidth: W, screenHeight: H });
    await send("Page.navigate", { url: `${BASE}#/${route}` });
    await sleep(2600);
    if (PLANT && checks === 0) {
      await evaluate(`(() => { const d = document.createElement('div'); d.style.cssText = 'width:2000px;height:10px'; document.body.appendChild(d); return 1; })()`);
    }
    checks++;
    const m = JSON.parse(await evaluate(MEASURE));
    const bad = m.docOverflow > 0 || m.clipped.length || m.vclipped.length || m.offscreen.length || m.overlaps.length;
    if (bad) {
      failures++;
      console.error(`✗ ${route} عند ${W}x${H}: المستند ${m.docOverflow}px`);
      m.clipped.slice(0, 4).forEach((c) => console.error(`   ${c}`));
      m.vclipped.slice(0, 4).forEach((c) => console.error(`   ${c}`));
      m.offscreen.slice(0, 4).forEach((c) => console.error(`   خارج الشاشة: ${c}`));
      m.overlaps.slice(0, 4).forEach((c) => console.error(`   ${c}`));
    } else {
      console.log(`✓ ${route} ${W}x${H}`);
    }
  }
}
ws.close();
closeTree(proc);
stop();
if (PLANT) {
  if (!failures) { console.error("✗ الغرس لم يُكشف — أُضيف عنصر أعرض من الشاشة ومرّت كل الحالات"); process.exit(1); }
  console.log(`✓ الغرس كُشف: ${failures} من ${checks} حالة سقطت بعنصر أعرض من الشاشة؛ والقصّ الرأسي والتلميح المغطّي لم يُغرَزا فلم يُشهَدا حمراوين`);
  process.exit(0);
}
if (failures) { console.error(`\n✗ ${failures} حالة فاشلة من ${checks}`); process.exit(1); }
console.log(`\n✓ ${checks} حالة سليمة: ${ROUTES.length} مسارًا × ${SIZES.length} مقاسين، المحوران معًا · التجاوز الأفقي وحده غُرِس`);
