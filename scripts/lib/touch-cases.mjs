// A selector names a scene or a specific scene/width pair, never a cross product.
export function selectTouchCases(input, scenes, widths) {
  const all = scenes.flatMap((route) => widths.map((width) => ({ route, width })));
  if (!input.trim()) return all;
  const tokens = input.split(",").map((token) => token.trim());
  for (const token of tokens) {
    if (!all.some(({ route, width }) => token === route || token === `${route}@${width.tag}`)) {
      throw new Error(`TOUCH_ONLY: محدّد غير معروف «${token}». المشاهد: ${scenes.join("، ")}؛ العروض: ${widths.map((w) => w.tag).join("، ")}`);
    }
  }
  return all.filter(({ route, width }) => tokens.includes(route) || tokens.includes(`${route}@${width.tag}`));
}
