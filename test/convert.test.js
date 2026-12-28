const test = require('node:test');
const assert = require('node:assert/strict');
const { findSettingsError, findVwToggleEdits } = require('../convert');

const defaults = { viewportWidth: 750, unitPrecision: 3, clampMinRatio: 0.5, minFontSize: 11 };

function toggle(text, { ranges = [{ start: 0, end: text.length }], ...settings } = {}) {
  return findVwToggleEdits(text, ranges, { ...defaults, ...settings }).reduceRight(
    (result, edit) => result.slice(0, edit.start) + edit.text + result.slice(edit.end),
    text
  );
}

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
  const invalid = {
    viewportWidth: [0, -1, '750', NaN, undefined],
    unitPrecision: [-1, 1.5, 11],
    clampMinRatio: [0, 1],
    minFontSize: [-1],
  };
  for (const [name, values] of Object.entries(invalid)) {
    for (const value of values) assert.match(findSettingsError({ ...defaults, [name]: value }), new RegExp(name));
  }
});
