const validState = (row) => {
  const { state, code } = row;
  if (state === "pass") return code === 0;
  if (state === "fail") return code === 1;
  if (state === "not-run") return code === null;
  if (state === "unmeasured") return code === null || (Number.isInteger(code) && code !== 0 && code !== 1);
  return false;
};

export function reviewLedgerRows(expected, results) {
  const names = new Set(expected);
  const rows = new Map(), seen = new Set(), invalid = [];
  for (const row of results) {
    const name = row?.name;
    if (!names.has(name)) { invalid.push("صفّ بلا اسم بوّابة متوقّع"); continue; }
    if (seen.has(name)) { rows.delete(name); invalid.push(`${name}: نتيجة مكرّرة`); continue; }
    seen.add(name);
    if (!validState(row)) { invalid.push(`${name}: حالة أو رمز غير صالح`); continue; }
    rows.set(name, row);
  }
  return { rows, invalid };
}
