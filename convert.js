// 변환하지 않는 구간을 먼저 소비하고, 남은 곳에서만 값(number, unit)을 찾는다.
// 닫히지 않은 문자열과 url()은 줄 끝에서 끝난 것으로 본다.
const TOKEN = new RegExp(
  [
    String.raw`\/\*[\s\S]*?(?:\*\/|$)`,
    String.raw`\/\/.*`,
    String.raw`"(?:\\[\s\S]|[^"\\\r\n])*"?`,
    String.raw`'(?:\\[\s\S]|[^'\\\r\n])*'?`,
    String.raw`\burl\((?:\s*"[^"\r\n]*"|\s*'[^'\r\n]*')?[^)\r\n]*\)?`,
    String.raw`@media\b(?:#\{[^}]*\}|[^{;])*`,
    String.raw`(?<![\w.\-\u0080-\uffff])(?<sign>[+-]?)(?<number>\d+(?:\.\d+)?|\.\d+)(?<unit>px|vw)(?!\w)`,
  ].join('|'),
  'gi'
);

function findSettingsError({ viewportWidth, unitPrecision, clampMinRatio, minFontSize }) {
  if (!(Number.isFinite(viewportWidth) && viewportWidth > 0)) return 'pxToFluid.viewportWidth must be greater than 0.';
  if (!(Number.isInteger(unitPrecision) && unitPrecision >= 0 && unitPrecision <= 10)) return 'pxToFluid.unitPrecision must be an integer from 0 to 10.';
  if (!(Number.isFinite(clampMinRatio) && clampMinRatio > 0 && clampMinRatio < 1)) return 'pxToFluid.clampMinRatio must be between 0 and 1.';
  if (!(Number.isFinite(minFontSize) && minFontSize >= 0)) return 'pxToFluid.minFontSize must be 0 or greater.';
  return null;
}

function format(value, precision) {
  return String(value.toFixed(precision)).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
}

function pxToVw(px, { viewportWidth, unitPrecision }) {
  return format((px * 100) / viewportWidth, unitPrecision);
}

// 반올림된 vw를 그대로 계산하면 4px이 3.994px이 되므로, 같은 vw가 되는 정수 px를 우선한다.
function vwToPx(vw, settings) {
  const exact = (vw * settings.viewportWidth) / 100;
  const nearest = Math.round(exact);
  const isSameVw = Number(pxToVw(nearest, settings)) === vw;
  return isSameVw ? String(nearest) : format(exact, settings.unitPrecision);
}

function isSelected(start, end, ranges) {
  return ranges.some((range) =>
    range.start === range.end
      ? start <= range.start && range.start <= end
      : start < range.end && range.start < end
  );
}

// ranges와 결과의 start/end는 모두 text 안의 위치다.
function findVwToggleEdits(text, ranges, settings) {
  const edits = [];
  for (const match of text.matchAll(TOKEN)) {
    const { sign, number, unit } = match.groups;
    if (!unit) continue;
    const start = match.index;
    const end = start + match[0].length;
    if (!isSelected(start, end, ranges)) continue;

    const isPx = unit.toLowerCase() === 'px';
    const converted = isPx ? pxToVw(Number(number), settings) : vwToPx(Number(number), settings);
    // 0이거나 반올림으로 0이 되는 값은 되돌릴 수 없으므로 그대로 둔다.
    if (Number(converted) === 0) continue;
    edits.push({ start, end, text: `${sign}${converted}${isPx ? 'vw' : 'px'}` });
  }
  return edits;
}

module.exports = { findSettingsError, findVwToggleEdits };
