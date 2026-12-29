const test = require('node:test');
const assert = require('node:assert/strict');
const { findSettingsError, findEdits } = require('../convert');

const defaults = { viewportWidth: 750, unitPrecision: 3, clampMinRatio: 0.5, minFontSize: 11 };

function convert(target, text, { ranges = [{ start: 0, end: text.length }], ...settings } = {}) {
  return findEdits(text, ranges, target, { ...defaults, ...settings }).edits.reduceRight(
    (result, edit) => result.slice(0, edit.start) + edit.text + result.slice(edit.end),
    text
  );
}

const toggle = (text, options) => convert('vw', text, options);
const toggleMin = (text, options) => convert('min', text, options);
const toggleClamp = (text, options) => convert('clamp', text, options);

function assertUnchanged(text) {
  assert.equal(toggle(text), text);
}

test('px와 vw를 서로 바꾼다', () => {
  assert.equal(toggle('4px'), '0.533vw');
  assert.equal(toggle('0.533vw'), '4px');
  assert.equal(toggle('margin: -4px .5px 8vw'), 'margin: -0.533vw 0.067vw 60px');
  assert.equal(toggle('10PX'), '1.333vw');
  assert.equal(toggle('750px', { unitPrecision: 0 }), '100vw');
});

test('정수 px는 왕복해도 값이 같다', () => {
  for (const viewportWidth of [375, 750, 1440, 1920]) {
    for (let px = 1; px <= viewportWidth; px++) {
      assert.equal(toggle(toggle(`${px}px`, { viewportWidth }), { viewportWidth }), `${px}px`);
    }
  }
});

test('0과 식별자 안의 숫자는 바꾸지 않는다', () => {
  assertUnchanged('0px 0vw');
  assertUnchanged('.icon-10px { --gap-10px: $size10px; }');
  assert.equal(toggle('1px', { unitPrecision: 0 }), '1px');
});

test('주석, 문자열, url(), @media 조건은 바꾸지 않는다', () => {
  assertUnchanged('/* 4px\n 8px */');
  assertUnchanged('// 4px');
  assertUnchanged(`content: "4px \\" 8px" '4px'`);
  assertUnchanged('background: url(img/ 10px.png) url("a) 10px.png")');
  assertUnchanged('@media #{$screen} and (min-width: 768px) {');
  assert.equal(toggle('@media (max-width: 768px) { a { top: 4px } }'), '@media (max-width: 768px) { a { top: 0.533vw } }');
  assert.equal(toggle('url(//a.com/4px.png) 4px // 4px\n4px'), 'url(//a.com/4px.png) 0.533vw // 4px\n0.533vw');
});

test('미완성 코드에서도 다음 줄부터 변환한다', () => {
  assert.equal(toggle('content: "4px\r\ntop: 4px'), 'content: "4px\r\ntop: 0.533vw');
  assert.equal(toggle('background: url(4px\ntop: 4px'), 'background: url(4px\ntop: 0.533vw');
  assertUnchanged('top: /* 4px');
});

test('선택 영역과 겹치는 값만 한 번 바꾼다', () => {
  const text = '4px 8px 12px';
  assert.equal(toggle(text, { ranges: [{ start: 5, end: 5 }] }), '4px 1.067vw 12px');
  assert.equal(toggle(text, { ranges: [{ start: 3, end: 4 }] }), text);
  assert.equal(toggle(text, { ranges: [{ start: 1, end: 5 }] }), '0.533vw 1.067vw 12px');
  assert.equal(toggle(text, { ranges: [{ start: 0, end: 0 }, { start: 2, end: 2 }] }), '0.533vw 8px 12px');
  assert.equal(toggle('/* a 4px */', { ranges: [{ start: 4, end: 8 }] }), '/* a 4px */');
});

test('잘못된 설정을 찾아낸다', () => {
  assert.equal(findSettingsError(defaults), null);
  assert.equal(findSettingsError({ ...defaults, maxWidth: null }), null);
  const invalid = {
    viewportWidth: [0, -1, '750', NaN, undefined],
    maxWidth: [0, -1, '500', NaN],
    unitPrecision: [-1, 1.5, 11],
    clampMinRatio: [0, 1],
    minFontSize: [-1],
  };
  for (const [name, values] of Object.entries(invalid)) {
    for (const value of values) assert.match(findSettingsError({ ...defaults, [name]: value }), new RegExp(name));
  }
});

test('px와 min/max를 서로 바꾼다', () => {
  assert.equal(toggleMin('4px'), 'min(0.533vw, 4px)');
  assert.equal(toggleMin('-4px'), 'max(-0.533vw, -4px)');
  assert.equal(toggleMin('margin: 0 -20px'), 'margin: 0 max(-2.667vw, -20px)');
  assert.equal(toggleMin('calc(100% - 20px)'), 'calc(100% - min(2.667vw, 20px))');
  for (const text of ['4px', '-4px', '1.5px', 'calc(100% - 20px)']) assert.equal(toggleMin(toggleMin(text)), text);
  assert.equal(toggleMin('0.533vw'), '0.533vw');
  assert.equal(toggleMin('0px'), '0px');
});

test('px와 clamp를 서로 바꾼다', () => {
  const cases = {
    'padding: 20px': 'padding: clamp(10px, 2.667vw, 20px)',
    'margin: -20px': 'margin: clamp(-20px, -2.667vw, -10px)',
    'font-size: 16px': 'font-size: clamp(11px, 2.133vw, 16px)',
    'font-size: 50px': 'font-size: clamp(25px, 6.667vw, 50px)',
    '$font-size-lg: 16px': '$font-size-lg: clamp(11px, 2.133vw, 16px)',
    '--font-size: 16px': '--font-size: clamp(11px, 2.133vw, 16px)',
    'font: 16px/20px Arial': 'font: clamp(11px, 2.133vw, 16px)/clamp(10px, 2.667vw, 20px) Arial',
    'a { font-size: 50px; top: 16px }': 'a { font-size: clamp(25px, 6.667vw, 50px); top: clamp(8px, 2.133vw, 16px) }',
  };
  for (const [px, clamp] of Object.entries(cases)) {
    assert.equal(toggleClamp(px), clamp);
    assert.equal(toggleClamp(clamp), px);
  }
});

test('최솟값 이하인 글자 크기만 건너뛴다', () => {
  const text = 'a { font-size: 11px; padding: 4px }';
  const { edits, skippedFontSizes } = findEdits(text, [{ start: 0, end: text.length }], 'clamp', defaults);
  assert.equal(skippedFontSizes, 1);
  assert.deepEqual(edits.map((edit) => edit.text), ['clamp(2px, 0.533vw, 4px)']);
});

test('clamp 최솟값 숫자의 위치를 알려준다', () => {
  for (const text of ['20px', '-20px']) {
    const [edit] = findEdits(text, [{ start: 0, end: 0 }], 'clamp', defaults).edits;
    assert.equal(edit.text.slice(edit.select.start, edit.select.end), '10');
  }
});

test('세 명령 모두 함수를 원래 px로 되돌린다', () => {
  const cases = {
    'min(0.80vw, 4px)': '4px',
    'min(4px,0.8vw)': '4px',
    'max( -0.8vw , -4px )': '-4px',
    'MIN(0.8vw, 4PX)': '4px',
    'clamp(12px, 13vw, 50px)': '50px',
    'clamp(-20px, -2.667vw, -10px)': '-20px',
    'clamp(\n  12px,\n  13vw,\n  50px\n)': '50px',
    'calc(1rem + min(1vw, 4px))': 'calc(1rem + 4px)',
  };
  for (const [text, px] of Object.entries(cases)) {
    for (const convertBack of [toggle, toggleMin, toggleClamp]) assert.equal(convertBack(text), px);
  }
  assert.equal(toggle('min(0.8vw, 4px)', { ranges: [{ start: 6, end: 6 }] }), '4px');
});

test('maxWidth에 맞춰 최댓값을 줄이고 원래 px로 되돌린다', () => {
  const options = { maxWidth: 500 };
  assert.equal(toggle('30px', options), '4vw');
  assert.equal(toggleMin('30px', options), 'min(4vw, 20px)');
  assert.equal(toggleMin('-30px', options), 'max(-4vw, -20px)');
  assert.equal(toggleClamp('30px', options), 'clamp(10px, 4vw, 20px)');
  assert.equal(toggleClamp('-30px', options), 'clamp(-20px, -4vw, -10px)');
  assert.equal(toggleClamp('font-size: 30px', options), 'font-size: clamp(11px, 4vw, 20px)');
  assert.equal(toggleClamp('font-size: 16px', options), 'font-size: 16px');
  for (let px = 1; px <= 750; px++) {
    for (const sign of ['', '-']) {
      const text = `${sign}${px}px`;
      for (const convertAny of [toggleMin, toggleClamp]) assert.equal(convertAny(convertAny(text, options), options), text);
    }
  }
  // maxWidth를 설정하기 전에 변환한 값도 원래 px로 돌아온다.
  assert.equal(toggleMin('min(4vw, 30px)', options), '30px');
});

test('다른 형태의 min/max/clamp는 내부까지 그대로 둔다', () => {
  const texts = [
    'min(100%, 300px)',
    'min(4px, 8px)',
    'min(1vw, 4px, 8px)',
    'clamp(1rem, 2vw, 3rem)',
    'clamp(1vw, 4px, 2vw)',
    'clamp(12px, calc(1px + 2vw), 50px)',
    'max(100%, min(1vw, 4px))',
    'min(#{$gap}, 300px)',
    'math.min(1vw, 4px)',
    'min(1vw, 4px; ',
  ];
  for (const text of texts) {
    for (const convertAny of [toggle, toggleMin, toggleClamp]) assert.equal(convertAny(text), text);
  }
  assert.equal(toggle('a { top: min(100%, 4px }\nb { top: 4px }'), 'a { top: min(100%, 4px }\nb { top: 0.533vw }');
  assert.equal(toggle('minmax(100px, 1fr)'), 'minmax(13.333vw, 1fr)');
});
