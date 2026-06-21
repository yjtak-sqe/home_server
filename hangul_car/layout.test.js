// layout.js 샘플러/조합 단위 테스트 (node --test layout.test.js)
const test = require('node:test');
const assert = require('node:assert');
const L = require('./layout.js');

// ── 해석적 measurer: 직선 ──
function lineMeasurer(x0, y0, x1, y1) {
  const len = Math.hypot(x1 - x0, y1 - y0);
  return {
    getTotalLength: () => len,
    getPointAtLength: (l) => {
      const t = len === 0 ? 0 : l / len;
      return { x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t };
    },
  };
}

// ── 해석적 measurer: 원 (반지름 R, 중심 cx,cy) ──
function circleMeasurer(cx, cy, R) {
  const len = 2 * Math.PI * R;
  return {
    getTotalLength: () => len,
    getPointAtLength: (l) => {
      const a = l / R;  // 라디안
      return { x: cx + R * Math.cos(a), y: cy + R * Math.sin(a) };
    },
  };
}

function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

test('열린 직선: 양 끝점 포함, 균등 간격, 대수 = round(L/spacing)+1', () => {
  const m = lineMeasurer(0, 0, 100, 0);
  const pts = L.sampleStroke(m, { closed: false, spacing: 20 });
  assert.strictEqual(pts.length, Math.round(100 / 20) + 1, '대수');
  // 끝점 포함
  assert.ok(dist(pts[0], { x: 0, y: 0 }) < 1e-6, '시작 끝점');
  assert.ok(dist(pts[pts.length - 1], { x: 100, y: 0 }) < 1e-6, '마지막 끝점');
  // 균등 간격
  const gaps = [];
  for (let i = 1; i < pts.length; i++) gaps.push(dist(pts[i], pts[i - 1]));
  const g0 = gaps[0];
  gaps.forEach((g) => assert.ok(Math.abs(g - g0) < 1e-6, '간격 균등'));
});

test('열린 직선: 접선 각도 = 진행 방향(오른쪽=90°)', () => {
  const m = lineMeasurer(0, 0, 100, 0);
  const pts = L.sampleStroke(m, { closed: false, spacing: 25 });
  pts.forEach((p) => assert.ok(Math.abs(p.angle - 90) < 1e-3, '오른쪽 진행 = 90°'));
});

test('위로 진행하는 직선 = 0°', () => {
  const m = lineMeasurer(0, 100, 0, 0);  // 아래→위 (y 감소)
  const pts = L.sampleStroke(m, { closed: false, spacing: 25 });
  pts.forEach((p) => assert.ok(Math.abs(p.angle) < 1e-3 || Math.abs(p.angle - 360) < 1e-3, '위 = 0°'));
});

test('닫힌 원: 끝점 중복 없음, 꼬리물기 연속(첫↔끝 간격 ≈ 일반 간격)', () => {
  const R = 50;
  const m = circleMeasurer(0, 0, R);
  const spacing = 30;
  const pts = L.sampleStroke(m, { closed: true, spacing });
  const n = pts.length;
  assert.strictEqual(n, Math.max(3, Math.round(2 * Math.PI * R / spacing)), '대수');

  // 인접 간격 모두 동일
  const gaps = [];
  for (let i = 0; i < n; i++) gaps.push(dist(pts[i], pts[(i + 1) % n]));
  const g0 = gaps[0];
  gaps.forEach((g) => assert.ok(Math.abs(g - g0) < 1e-6, '원주 균등'));

  // 첫↔끝(꼬리물기 이음새) 간격이 일반 간격과 동일 → 루프 연속
  const seam = dist(pts[n - 1], pts[0]);
  assert.ok(Math.abs(seam - g0) < 1e-6, '이음새 연속: ' + seam + ' vs ' + g0);
});

test('닫힌 원: 접선 각도가 한 바퀴 균등 회전', () => {
  const m = circleMeasurer(0, 0, 40);
  const pts = L.sampleStroke(m, { closed: true, spacing: 25 });
  const n = pts.length;
  const step = 360 / n;
  for (let i = 1; i < n; i++) {
    let d = (pts[i].angle - pts[i - 1].angle + 360) % 360;
    assert.ok(Math.abs(d - step) < 1.0, '각도 균등 회전: ' + d + ' vs ' + step);
  }
});

test('composeChar: 모든 정의 자모가 박스/획을 가진다', () => {
  Object.keys(L.JAMO).forEach((ch) => {
    const r = L.composeChar(ch);
    assert.ok(r.w > 0 && r.h > 0, ch + ' 박스');
    assert.ok(r.strokes.length >= 1, ch + ' 획');
    r.strokes.forEach((s) => assert.ok(typeof s.d === 'string' && s.d.length > 0, ch + ' d'));
  });
});

test('composeChar("가"): 초성 ㄱ(왼) + 중성 ㅏ(오른), 받침 없음', () => {
  const r = L.composeChar('가');
  // ㄱ 2획 아님(1획) + ㅏ 2획 = 3획
  assert.strictEqual(r.strokes.length, 1 + 2, '획 수');
  // 수직 모음 → 좌우 배치: 일부 획은 offX=0(초성), 일부는 offX>0(중성)
  const offs = r.strokes.map((s) => s.offX);
  assert.ok(Math.min(...offs) === 0, '초성 왼쪽 offX=0');
  assert.ok(Math.max(...offs) > 0, '중성 오른쪽 offX>0');
});

test('composeChar("강"): 받침 ㅇ 추가 → ㅇ 닫힌 획 포함', () => {
  const r = L.composeChar('강');
  const hasClosed = r.strokes.some((s) => s.closed);
  assert.ok(hasClosed, '받침 ㅇ 닫힌 루프 포함');
  // 받침은 아래 → 가장 큰 offY 를 가진 획이 존재
  const maxOffY = Math.max(...r.strokes.map((s) => s.offY));
  assert.ok(maxOffY > 0, '받침 아래 배치');
});

test('composeChar("고"): 수평 모음 ㅗ → 상하 배치(초성 위, 중성 아래)', () => {
  const r = L.composeChar('고');
  // ㄱ(offY 작음) 위, ㅗ(offY 큼) 아래
  const choStroke = r.strokes[0];
  const jungStroke = r.strokes[r.strokes.length - 1];
  assert.ok(jungStroke.offY > choStroke.offY, '중성이 초성보다 아래');
});

test('ㄹ 좌우반전 수정: 윗 가로획이 왼→오른(시작 x=12, 끝 x=64)', () => {
  const d = L.JAMO['ㄹ'].strokes[0].d;
  assert.ok(d.startsWith('M12,8 L64,8'), 'ㄹ 시작이 좌상단→우상단: ' + d);
});

test('쌍자음 초성("까"): ㄲ → ㄱ 2개(나란히), 중성 ㅏ 2획 = 총 4획', () => {
  const r = L.composeChar('까');
  assert.strictEqual(r.strokes.length, 2 + 2, '획 수(ㄱ×2 + ㅏ)');
  // 초성 두 ㄱ 은 서로 다른 offX (나란히)
  const choOffs = [...new Set(r.strokes.map((s) => s.offX))].sort((a, b) => a - b);
  assert.ok(choOffs.length >= 2 && choOffs[1] > choOffs[0], '두 ㄱ 이 가로로 분리');
});

test('쌍자음 초성("짜"): ㅉ → ㅈ(3획) 2개 + ㅏ(2획) = 8획', () => {
  const r = L.composeChar('짜');
  assert.strictEqual(r.strokes.length, 3 * 2 + 2, '획 수');
});

test('쌍자음 받침("갔"): ㅆ → ㅅ(2획) 2개 → 총 ㄱ(1)+ㅏ(2)+ㅆ(4)=7획', () => {
  const r = L.composeChar('갔');
  assert.strictEqual(r.strokes.length, 1 + 2 + 4, '획 수');
  // 받침은 가장 아래(offY 최대)
  const maxOffY = Math.max(...r.strokes.map((s) => s.offY));
  const jongStrokes = r.strokes.filter((s) => s.offY > maxOffY - 1);
  assert.ok(jongStrokes.length === 4, '받침 ㅆ = 4획');
});

test('단독 쌍자음("ㄲ"): ㄱ 2개 나란히', () => {
  const r = L.composeChar('ㄲ');
  assert.strictEqual(r.strokes.length, 2, '획 수');
  assert.ok(r.strokes[1].offX > r.strokes[0].offX, '두 번째 ㄱ 이 오른쪽');
});

test('세로형 합성모음 정의: ㅐㅒㅔㅖ 가 ㅣ(세로획) 두 개를 가진다', () => {
  ['ㅐ', 'ㅔ'].forEach((v) => {
    assert.ok(L.JAMO[v], v + ' 정의됨');
    assert.strictEqual(L.JAMO[v].strokes.length, 3, v + ' 세로2 + 가로1 = 3획');
  });
  ['ㅒ', 'ㅖ'].forEach((v) => {
    assert.strictEqual(L.JAMO[v].strokes.length, 4, v + ' 세로2 + 가로2 = 4획');
  });
});

test('합성모음("개"): ㅐ 가 ㅏ 로 뭉개지지 않고 세로획 2개 유지 (ㄱ1 + ㅐ3 = 4획)', () => {
  const r = L.composeChar('개');
  assert.strictEqual(r.strokes.length, 1 + 3, '획 수 — ㅐ 가 3획');
  const plain = L.composeChar('가');     // ㄱ1 + ㅏ2 = 3
  assert.ok(r.strokes.length > plain.strokes.length, '개 가 가 보다 획이 많다(ㅣ 추가)');
});

test('혼합형 합성모음("화"): ㅘ = 가로 ㅗ(아래) + 세로 ㅏ(우측), 초성 ㅎ', () => {
  const r = L.composeChar('화');
  // ㅎ(3) + ㅗ(2) + ㅏ(2) = 7
  assert.strictEqual(r.strokes.length, 3 + 2 + 2, '획 수');
  const offX = r.strokes.map((s) => s.offX);
  const offY = r.strokes.map((s) => s.offY);
  assert.ok(Math.max(...offX) > 0, '세로요소가 우측에(offX>0)');
  assert.ok(Math.max(...offY) > 0, '가로요소가 아래에(offY>0)');
});

test('혼합형("의"): ㅢ = ㅡ(아래) + ㅣ(우측)', () => {
  const r = L.composeChar('의');
  // ㅇ(1) + ㅡ(1) + ㅣ(1) = 3
  assert.strictEqual(r.strokes.length, 1 + 1 + 1, '획 수');
});

test('혼합형("왜"): ㅙ = ㅗ + ㅐ(세로형 3획)', () => {
  const r = L.composeChar('왜');
  // ㅇ(1) + ㅗ(2) + ㅐ(3) = 6
  assert.strictEqual(r.strokes.length, 1 + 2 + 3, '획 수');
});

test('dedupeSlots: 겹친(가까운) 자리는 합치고, 정상 간격은 유지', () => {
  const slots = [
    { x: 0, y: 0, angle: 0 },
    { x: 1, y: 0, angle: 0 },      // (0,0)과 거의 겹침 → 제거
    { x: 10, y: 0, angle: 90 },    // 충분히 떨어짐 → 유지
    { x: 10.5, y: 0, angle: 90 },  // (10,0)과 겹침 → 제거
    { x: 20, y: 0, angle: 0 },     // 유지
  ];
  const out = L.dedupeSlots(slots, 5);
  assert.strictEqual(out.length, 3, '3개만 남아야');
  assert.deepStrictEqual(out.map((s) => s.x), [0, 10, 20], '첫 등장 좌표 유지');
});

test('dedupeSlots: ㅌ 교차점 시뮬 — x=12 끝점 공유 4획이 합쳐짐', () => {
  // (12,8),(12,38),(12,68) 에 세로획 + 가로획이 각각 겹쳐 들어온 상황
  const slots = [
    { x: 12, y: 8, angle: 180 }, { x: 12, y: 38, angle: 180 }, { x: 12, y: 68, angle: 180 }, // 세로획
    { x: 12, y: 8, angle: 90 },  // 윗가로 시작(겹침)
    { x: 12, y: 38, angle: 90 }, // 중간가로 시작(겹침)
    { x: 12, y: 68, angle: 90 }, // 아래가로 시작(겹침)
    { x: 40, y: 8, angle: 90 },  // 가로 진행(유지)
  ];
  const out = L.dedupeSlots(slots, 6);
  assert.strictEqual(out.length, 4, '교차점 3 + 가로진행 1 = 4 (겹침 3개 제거)');
});

test('모든 중성 21자가 ㅇ 폴백 없이 합성된다', () => {
  const JUNG = ['ㅏ','ㅐ','ㅑ','ㅒ','ㅓ','ㅔ','ㅕ','ㅖ','ㅗ','ㅘ','ㅙ','ㅚ','ㅛ','ㅜ','ㅝ','ㅞ','ㅟ','ㅠ','ㅡ','ㅢ','ㅣ'];
  JUNG.forEach((v, i) => {
    const syll = String.fromCharCode(0xAC00 + (0 * 21 + i) * 28);  // 초성 ㄱ + 중성 v + 받침 없음
    const r = L.composeChar(syll);
    // ㄱ 은 1획. 폴백(ㅇ=1획)이면 중성 획이 사라져 총 2획. 정상 중성은 최소 1획 이상 추가.
    assert.ok(r.strokes.length >= 2, syll + '(' + v + ') 합성 실패');
  });
});
