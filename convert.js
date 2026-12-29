const LENGTH = String.raw`(?<sign>[+-]?)(?<number>\d+(?:\.\d+)?|\.\d+)(?<unit>px|vw)`;

// 변환하지 않는 구간을 먼저 소비하고, 남은 곳에서만 함수와 값을 찾는다.
// 닫히지 않은 문자열과 url()은 줄 끝에서 끝난 것으로 본다.
const TOKEN = [
  String.raw`\/\*[\s\S]*?(?:\*\/|$)`,
  String.raw`\/\/.*`,
  String.raw`"(?:\\[\s\S]|[^"\\\r\n])*"?`,
  String.raw`'(?:\\[\s\S]|[^'\\\r\n])*'?`,
  String.raw`\burl\((?:\s*"[^"\r\n]*"|\s*'[^'\r\n]*')?[^)\r\n]*\)?`,
  String.raw`@media\b(?:#\{[^}]*\}|[^{;])*`,
  String.raw`(?<![\w-])(?<name>min|max|clamp)\(`,
  String.raw`(?<![\w.\-\u0080-\uffff])${LENGTH}(?!\w)`,
].join('|');

const ARGUMENT = new RegExp(String.raw`^\s*${LENGTH}\s*$`, 'i');

function findSettingsError({ viewportWidth, maxWidth, unitPrecision, clampMinRatio, minFontSize }) {
  if (!(Number.isFinite(viewportWidth) && viewportWidth > 0)) return 'pxToFluid.viewportWidth must be greater than 0.';
  if (maxWidth != null && !(Number.isFinite(maxWidth) && maxWidth > 0)) return 'pxToFluid.maxWidth must be greater than 0, or null.';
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

// 화면이 maxWidth보다 넓어져도 더 커지지 않도록 최댓값을 줄인다. maxWidth가 없으면 원래 값을 그대로 쓴다.
function capPx(number, { viewportWidth, maxWidth, unitPrecision }) {
  return maxWidth == null ? number : format((Number(number) * maxWidth) / viewportWidth, unitPrecision);
}

// 여는 괄호 다음 위치에서 시작해 함수가 끝나는 위치를 찾는다. 닫히지 않았으면 선언 끝에서 멈춘다.
function findFunctionEnd(text, start) {
  const boundary = /#\{[^}]*\}|[();{}]/g;
  boundary.lastIndex = start;
  let depth = 1;
  for (let match; (match = boundary.exec(text)); ) {
    if (match[0] === '(') depth++;
    else if (match[0] === ')') depth--;
    else if (match[0].length === 1) return match.index;
    if (depth === 0) return boundary.lastIndex;
  }
  return text.length;
}

// min/max(px와 vw 한 쌍), clamp(px, vw, px)만 되돌린다. 그 밖의 형태는 null이다.
function functionToPx(name, argumentsText, settings) {
  const lengths = argumentsText.split(',').map((argument) => argument.match(ARGUMENT)?.groups);
  if (lengths.includes(undefined)) return null;
  const units = lengths.map(({ unit }) => unit.toLowerCase()).join();
  const isSupported = name.toLowerCase() === 'clamp' ? units === 'px,vw,px' : units === 'px,vw' || units === 'vw,px';
  if (!isSupported) return null;
  // px는 maxWidth에 맞춰 줄어든 값일 수 있으므로, maxWidth와 관계없는 vw로 원래 px를 구한다.
  if (settings.maxWidth != null) {
    const vw = lengths.find(({ unit }) => unit.toLowerCase() === 'vw');
    return `${vw.sign}${vwToPx(Number(vw.number), settings)}px`;
  }
  const largest = lengths
    .filter(({ unit }) => unit.toLowerCase() === 'px')
    .reduce((a, b) => (Number(b.number) > Number(a.number) ? b : a));
  return `${largest.sign}${largest.number}px`;
}

function isFontSize(text, start) {
  const declarationStart = Math.max(...[';', '{', '}'].map((mark) => text.lastIndexOf(mark, start - 1))) + 1;
  const declaration = text.slice(declarationStart, start).match(/([\w$-]+)\s*:([^:]*)$/);
  if (!declaration) return false;
  const [, property, precedingValue] = declaration;
  return /font-size/i.test(property) || (/^font$/i.test(property) && !precedingValue.includes('/'));
}

function pxToMin(sign, number, vw) {
  return sign === '-' ? `max(-${vw}vw, -${number}px)` : `min(${vw}vw, ${number}px)`;
}

// select는 변환 직후 바로 고칠 수 있도록 선택할 최솟값 숫자의 위치다.
function pxToClamp(sign, number, vw, minimum) {
  const isNegative = sign === '-';
  const beforeMinimum = isNegative ? `clamp(-${number}px, -${vw}vw, -` : 'clamp(';
  const afterMinimum = isNegative ? 'px)' : `px, ${vw}vw, ${number}px)`;
  return {
    text: beforeMinimum + minimum + afterMinimum,
    select: { start: beforeMinimum.length, end: beforeMinimum.length + minimum.length },
  };
}

function isSelected(start, end, ranges) {
  return ranges.some((range) =>
    range.start === range.end
      ? start <= range.start && range.start <= end
      : start < range.end && range.start < end
  );
}

// target은 px를 바꿀 형태('vw' | 'min' | 'clamp')다. ranges와 edits의 start/end는 모두 text 안의 위치다.
function findEdits(text, ranges, target, settings) {
  const edits = [];
  let skippedFontSizes = 0;
  const token = new RegExp(TOKEN, 'gi');

  for (let match; (match = token.exec(text)); ) {
    const { name, sign, number, unit } = match.groups;
    const start = match.index;

    if (name) {
      const argumentsStart = token.lastIndex;
      const end = findFunctionEnd(text, argumentsStart);
      token.lastIndex = end;
      // math.min()처럼 모듈 이름이 붙은 Sass 함수는 건드리지 않는다.
      if (text[start - 1] === '.' || text[end - 1] !== ')' || !isSelected(start, end, ranges)) continue;
      const px = functionToPx(name, text.slice(argumentsStart, end - 1), settings);
      if (px) edits.push({ start, end, text: px });
      continue;
    }

    const end = token.lastIndex;
    if (!unit || !isSelected(start, end, ranges)) continue;

    // 0이거나 반올림으로 0이 되는 값은 되돌릴 수 없으므로 그대로 둔다.
    if (unit.toLowerCase() === 'vw') {
      const px = vwToPx(Number(number), settings);
      if (target === 'vw' && Number(px) !== 0) edits.push({ start, end, text: `${sign}${px}px` });
      continue;
    }
    const vw = pxToVw(Number(number), settings);
    if (Number(vw) === 0) continue;

    const cap = capPx(number, settings);
    if (target === 'vw') {
      edits.push({ start, end, text: `${sign}${vw}vw` });
    } else if (target === 'min') {
      edits.push({ start, end, text: pxToMin(sign, cap, vw) });
    } else {
      const floor = isFontSize(text, start) ? settings.minFontSize : 0;
      if (Number(cap) <= floor) {
        skippedFontSizes++;
        continue;
      }
      const minimum = format(Math.max(Number(cap) * settings.clampMinRatio, floor), settings.unitPrecision);
      edits.push({ start, end, ...pxToClamp(sign, cap, vw, minimum) });
    }
  }
  return { edits, skippedFontSizes };
}

module.exports = { findSettingsError, findEdits };
