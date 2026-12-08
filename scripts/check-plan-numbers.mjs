// أرقام نثر الخطط: كل رقم يكتبه مؤلف الخطة بيده في `teaching.ts` يجب أن يكون رقمًا
// يملكه التطبيق نفسه — في بنك أسئلة الوحدة، أو في بياناتها (الطبقات، الصفائح، الكوارث).
// الرقم الذي يوجد في الخطة وحدها رقمٌ بلا مراجعة: لا جدول الادّعاءات يقرأه ولا بوّابة
// أخرى تراه، وهو بالضبط الشكل الذي جعل خطة البراكين تقول «إلى 75%» والمنزلق ينتهي عند 78.
//
// ما يقيسه: وجود الرقم في بيانات الوحدة، لا موضعه. رقمٌ موجود في الوحدة ومعلَّق على كمية
// أخرى يمرّ من هنا؛ ذلك يُقرأ لا يُقاس.
//
// وما لا يقيسه يُقال صراحةً في المخرجات: الجمل التي لا رقم فيها خارج هذا الفحص كلّيًّا،
// وتُطبع بأعدادها لتبقى مرئية. بوّابة تُوهم بمراجعة النثر أسوأ من لا بوّابة.
//
// والرقم المأخوذ من ثابت في الشيفرة (`${SILICA_RANGE.max}`) لا يُحسب هنا: نصّه في المصدر
// ليس رقمًا مكتوبًا بيد، وقيمته تأتي من الثابت الذي يقرأه المنزلق نفسه — وهو الشكل المطلوب.
import { readFileSync } from 'node:fs';
import * as content from '../src/data/content.ts';
import { CAT } from '../src/data/copy.ts';

const SOURCE = readFileSync(new URL('../src/data/teaching.ts', import.meta.url), 'utf8');
const NUMS = /\d+(?:[.,]\d+)?/g;
const normal = (n) => n.replace(',', '');

// بيانات كل وحدة: أسئلتها ومعجمها من content.ts، ومعها المجموعة التي تعتمد عليها.
const EXTRA = { layers: ['earthLayers'], plates: ['plates', 'boundaries'], history: ['disasters'] };

function strings(v, out = []) {
  if (typeof v === 'string') out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => strings(x, out));
  else if (v && typeof v === 'object') Object.values(v).forEach((x) => strings(x, out));
  return out;
}

function corpusFor(page) {
  const cat = CAT[page];
  const parts = [];
  for (const [name, value] of Object.entries(content)) {
    if (!Array.isArray(value)) continue;
    if (name === 'quiz' || name === 'glossary') strings(value.filter((x) => x.cat === cat), parts);
    else if ((EXTRA[page] || []).includes(name)) strings(value, parts);
  }
  return new Set((parts.join(' ').match(NUMS) || []).map(normal));
}

// نثر الخطة كما كُتب في المصدر، لا كما يُحسب: القالب `${...}` لا يُعدّ رقمًا.
function fieldsOf(block) {
  const fields = [];
  const grab = (name) => {
    const re = new RegExp(`${name}:\\s*(?:"([^"]*)"|\`([^\`]*)\`)`, 'g');
    for (const m of block.matchAll(re)) fields.push([name, m[1] ?? m[2]]);
  };
  for (const name of ['move', 'check', 'says']) grab(name);
  return fields;
}

const blocks = SOURCE.split(/\n\s*\{\s*\n\s*page:\s*"/).slice(1).map((b) => ({
  page: b.slice(0, b.indexOf('"')),
  body: b,
}));

// غرس: رقم يُحقن في نثر أول خطة كما لو كُتب بيد ولم يوجد في بيانات الوحدة. البوّابة يجب
// أن تُخفق وتسمّي الموضع، وإلا فهي تقرأ ولا تحكم.
if (process.env.PLAN_NUMBERS_PLANT) {
  const target = blocks[0];
  target.body = target.body.replace(/(move:\s*")([^"]{0,40})/, "$1$2 9876 ");
}

const problems = [];
let judged = 0;
let silent = 0;
const silentByPage = [];

for (const { page, body } of blocks) {
  const corpus = corpusFor(page);
  for (const [name, text] of fieldsOf(body)) {
    const nums = [...new Set(text.match(NUMS) || [])];
    if (nums.length === 0) {
      silent += 1;
      silentByPage.push(`${page}.${name}`);
      continue;
    }
    judged += 1;
    for (const n of nums) {
      if (!corpus.has(normal(n))) {
        problems.push(`${page}.${name}: الرقم ${n} ليس في بيانات الوحدة — «${text.slice(0, 70)}…»`);
      }
    }
  }
}

if (problems.length) {
  console.error('check:plan-numbers — نثر الخطة يحمل أرقامًا لا يملكها التطبيق');
  for (const p of problems) console.error('  ' + p);
  console.error('أصلح الرقم في الخطة، أو اجعله يأتي من ثابت يقرأه التطبيق (كما SILICA_RANGE)، ولا تُخفِّض الفحص.');
  process.exit(1);
}

console.log(
  `check:plan-numbers — جمل فيها أرقام: ${judged}، وكل رقم منها موجود في بيانات وحدته (بنكها ومعجمها ومجموعتها). ` +
    `ولا يحكم هذا الفحص على موضع الرقم، ولا على جملة بلا رقم: جمل بلا أي رقم ${silent} في ${blocks.length} وحدة، وهي خارج الفحص وتُقرأ بالعين (${silentByPage.join('، ')}).`,
);
