// The reading-state header states how many checks `verify` runs, split into source and
// render. That number is a derived fact: it is the expansion of verify:code and
// verify:render in package.json. Written by hand it was correct the day it was typed and
// wrong from the next gate onward (it read 34 against a real 42). This gate derives it and
// fails when the document disagrees, so the count cannot drift again.
//
// It measures the counts only. It says nothing about whether any of the named checks in
// the document is the check that actually runs, and it says nothing about the prose.
import { readFileSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
const scripts = JSON.parse(readFileSync(new URL('package.json', ROOT), 'utf8')).scripts;
const doc = readFileSync(new URL('docs/reading-state.md', ROOT), 'utf8');

function expand(name) {
  const body = scripts[name];
  if (body === undefined) throw new Error(`package.json has no script named ${name}`);
  const steps = [];
  for (const raw of body.split('&&')) {
    const part = raw.trim();
    if (part === '') continue;
    const delegated = /^npm run ([A-Za-z0-9:_-]+)$/.exec(part);
    if (delegated) steps.push(...expand(delegated[1]));
    else steps.push(part);
  }
  return steps;
}

const code = expand('verify:code');
const render = expand('verify:render');
const real = { source: code.length, render: render.length, total: code.length + render.length };

// Arabic-Indic digits are built from code points so this file stays free of them; the
// numeral gate reads every script source.
const digit = (cp) => String.fromCharCode(cp);
const toInt = (s) => Number(s.replace(/[\u0660-\u0669]/g, (c) => String(c.charCodeAt(0) - 0x0660)));

const header = /^##\s*مُبوَّب\s*—\s*([\u0660-\u0669]+)\s*فحصًا/m.exec(doc);
const sourceLine = /المصدر\s*\(([\u0660-\u0669]+)\)/.exec(doc);
const renderLine = /العرض والطباعة\s*\(([\u0660-\u0669]+)\)/.exec(doc);

const missing = [
  ['the header total in docs/reading-state.md', header],
  ['the source count in docs/reading-state.md', sourceLine],
  ['the render count in docs/reading-state.md', renderLine],
].filter(([, m]) => m === null);

if (missing.length) {
  console.error('check:inventory — could not read ' + missing.map(([what]) => what).join(', '));
  console.error('The gate derives the counts from package.json and needs all three numbers stated in the header to compare against.');
  process.exit(1);
}

const stated = { total: toInt(header[1]), source: toInt(sourceLine[1]), render: toInt(renderLine[1]) };
const rows = [
  ['total', stated.total, real.total],
  ['source', stated.source, real.source],
  ['render', stated.render, real.render],
];
const wrong = rows.filter(([, s, r]) => s !== r);

if (wrong.length) {
  console.error('check:inventory — docs/reading-state.md disagrees with package.json');
  for (const [what, s, r] of wrong) console.error(`  ${what}: document says ${s}, scripts expand to ${r}`);
  console.error('Fix the document. If a check was added, the count follows from the scripts, not from the document.');
  process.exit(1);
}

console.log(
  `check:inventory — reading-state header matches the scripts: ${real.total} checks, ${real.source} source, ${real.render} render (verify:code + verify:render expanded)`,
);
