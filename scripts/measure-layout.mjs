// قياس أين يذهب وقت Style & Layout على الرئيسية: إعادة حساب الأنماط مقابل التخطيط،
// وعدد عقد DOM، وعدد المرات التي يُعاد فيها تخطيط العقدة نفسها قبل الرسم الأول.
// الطريقة: نشغّل Chrome بمنفذ تصحيح، نفعّل تسجيل Trace عبر CDP، نحمّل الصفحة بمعالج مخفّض 4×،
// ثم نجمع أحداث UpdateLayoutTree (أنماط) وLayout (تخطيط) ونحصي dirtyObjects.
import "./lib/self-wrap.mjs";
import { closeTree } from "./lib/chrome-lifecycle.mjs";
import { spawn, execFileSync } from "node:child_process";

const URL_TO_MEASURE = process.argv[2] || "http://127.0.0.1:4178/";
const PORT = 9333;
const chrome = ["google-chrome", "google-chrome-stable", "chromium"]
  .find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
if (!chrome) { console.error("✗ لا Chrome"); process.exit(1); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`,
  "--user-data-dir=/tmp/cdp-layout", "about:blank"], { stdio: "ignore" });

async function targets() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await r.json();
      const page = list.find((t) => t.type === "page");
      if (page) return page;
    } catch { /* لم يجهز */ }
    await sleep(250);
  }
  throw new Error("لم يفتح Chrome منفذ التصحيح");
}

const page = await targets();
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

let id = 0;
const pending = new Map();
const events = [];
ws.onmessage = (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  else if (msg.method === "Tracing.dataCollected") events.push(...msg.params.value);
};
const send = (method, params = {}) => new Promise((res) => {
  const mid = ++id;
  pending.set(mid, res);
  ws.send(JSON.stringify({ id: mid, method, params }));
});

await send("Page.enable");
await send("Runtime.enable");
await send("Emulation.setCPUThrottlingRate", { rate: 4 });
await send("Network.enable");
await send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 1.6 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8 });
await send("Tracing.start", { categories: "devtools.timeline,disabled-by-default-devtools.timeline,blink.user_timing", transferMode: "ReportEvents" });
await send("Page.navigate", { url: URL_TO_MEASURE });
await sleep(9000);
await send("Tracing.end");
await sleep(1500);

const dom = await send("Runtime.evaluate", {
  expression: "JSON.stringify({nodes: document.querySelectorAll('*').length, html: document.documentElement.outerHTML.length, text: document.body.innerText.length})",
  returnByValue: true,
});
const counts = JSON.parse(dom.result?.result?.value || "{}");

const sum = (name) => events.filter((e) => e.name === name).reduce((a, e) => a + (e.dur || 0), 0) / 1000;
const countOf = (name) => events.filter((e) => e.name === name).length;

// حركة التخطيط: كم عقدة أُعيد تخطيطها في كل حدث Layout، وكم مرة تكرّرت العقدة نفسها
const layouts = events.filter((e) => e.name === "Layout");
let dirtyTotal = 0;
const perNode = new Map();
for (const l of layouts) {
  const n = l.args?.beginData?.dirtyObjects ?? l.args?.data?.dirtyObjects ?? 0;
  dirtyTotal += n;
  if (l.args?.beginData?.frame) perNode.set(l.args.beginData.frame, (perNode.get(l.args.beginData.frame) || 0) + 1);
}
const styleEvents = events.filter((e) => e.name === "UpdateLayoutTree");
let styleNodes = 0;
for (const s of styleEvents) styleNodes += s.args?.elementCount ?? 0;

console.log(JSON.stringify({
  url: URL_TO_MEASURE,
  domNodes: counts.nodes,
  htmlKB: Math.round((counts.html || 0) / 1024),
  textChars: counts.text,
  recalcStyleMs: Math.round(sum("UpdateLayoutTree")),
  recalcStyleEvents: styleEvents.length,
  styleElements: styleNodes,
  layoutMs: Math.round(sum("Layout")),
  layoutEvents: layouts.length,
  layoutDirtyNodes: dirtyTotal,
  paintMs: Math.round(sum("Paint")),
  scriptMs: Math.round(sum("EvaluateScript") + sum("FunctionCall")),
}, null, 2));

ws.close();
closeTree(proc);
