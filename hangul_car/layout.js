// 한글 자모 곡선 레이아웃 모듈
// 각 자모를 SVG path(중심선)로 정의하고, 획을 따라 자동차 주차 자리를 균등 샘플링한다.
// 브라우저(<script>)와 Node(require) 양쪽에서 사용 가능.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HangulLayout = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ── 자모 정의 ─────────────────────────────────────────────────────────────
  // box: 자모의 자연 바운딩 박스(연속 단위). strokes[].d 는 0..w,0..h 로컬 좌표.
  // closed:true 는 시작↔끝이 이어지는 루프(ㅇ,ㅁ 등) → 꼬리물기 배치.
  const JAMO = {
    // 자음
    'ㄱ': { box:{w:78,h:70}, strokes:[{d:'M8,8 L70,8 L70,62'}] },
    'ㄴ': { box:{w:70,h:78}, strokes:[{d:'M10,6 L10,70 L62,70'}] },
    'ㄷ': { box:{w:72,h:74}, strokes:[
      {d:'M12,6 L12,68'}, {d:'M12,6 L66,6'}, {d:'M12,68 L66,68'} ] },
    'ㄹ': { box:{w:72,h:84}, strokes:[{d:'M12,8 L64,8 L64,42 L12,42 L12,76 L64,76'}] },
    'ㅁ': { box:{w:72,h:72}, strokes:[{d:'M10,10 L62,10 L62,62 L10,62 Z', closed:true}] },
    'ㅂ': { box:{w:72,h:78}, strokes:[
      {d:'M14,8 L14,70'}, {d:'M58,8 L58,70'}, {d:'M14,42 L58,42'}, {d:'M14,70 L58,70'} ] },
    'ㅅ': { box:{w:76,h:78}, strokes:[
      {d:'M38,8 Q30,30 12,72'}, {d:'M38,8 Q46,30 64,72'} ] },
    'ㅇ': { box:{w:76,h:76}, strokes:[
      {d:'M8,38 A30,30 0 1 1 68,38 A30,30 0 1 1 8,38 Z', closed:true}] },
    'ㅈ': { box:{w:76,h:74}, strokes:[
      {d:'M10,12 L66,12'}, {d:'M38,12 Q30,36 14,68'}, {d:'M38,12 Q46,36 62,68'} ] },
    'ㅊ': { box:{w:76,h:84}, strokes:[
      {d:'M38,6 L38,16'}, {d:'M10,26 L66,26'},
      {d:'M38,26 Q30,50 14,78'}, {d:'M38,26 Q46,50 62,78'} ] },
    'ㅋ': { box:{w:78,h:74}, strokes:[{d:'M8,10 L70,10 L70,66'}, {d:'M40,40 L70,40'}] },
    'ㅌ': { box:{w:72,h:76}, strokes:[
      {d:'M12,8 L12,68'}, {d:'M12,8 L66,8'}, {d:'M12,38 L62,38'}, {d:'M12,68 L66,68'} ] },
    'ㅍ': { box:{w:78,h:66}, strokes:[
      {d:'M8,14 L70,14'}, {d:'M8,58 L70,58'}, {d:'M26,14 L26,58'}, {d:'M52,14 L52,58'} ] },
    'ㅎ': { box:{w:76,h:86}, strokes:[
      {d:'M38,4 L38,14'}, {d:'M12,24 L64,24'},
      {d:'M16,56 A22,22 0 1 1 60,56 A22,22 0 1 1 16,56 Z', closed:true}] },
    // 모음 — 수직(좌우 결합)
    'ㅏ': { box:{w:58,h:100}, strokes:[{d:'M18,6 L18,94'}, {d:'M18,50 L52,50'}] },
    'ㅑ': { box:{w:58,h:100}, strokes:[{d:'M18,6 L18,94'}, {d:'M18,36 L52,36'}, {d:'M18,64 L52,64'}] },
    'ㅓ': { box:{w:58,h:100}, strokes:[{d:'M40,6 L40,94'}, {d:'M6,50 L40,50'}] },
    'ㅕ': { box:{w:58,h:100}, strokes:[{d:'M40,6 L40,94'}, {d:'M6,36 L40,36'}, {d:'M6,64 L40,64'}] },
    'ㅣ': { box:{w:24,h:100}, strokes:[{d:'M12,6 L12,94'}] },
    // 합성모음 — 세로형(우측 결합): 기본모음 + ㅣ
    'ㅐ': { box:{w:64,h:100}, strokes:[{d:'M16,6 L16,94'}, {d:'M16,52 L46,52'}, {d:'M46,6 L46,94'}] },
    'ㅒ': { box:{w:64,h:100}, strokes:[{d:'M16,6 L16,94'}, {d:'M16,38 L46,38'}, {d:'M16,66 L46,66'}, {d:'M46,6 L46,94'}] },
    'ㅔ': { box:{w:64,h:100}, strokes:[{d:'M18,6 L18,94'}, {d:'M18,52 L48,52'}, {d:'M48,6 L48,94'}] },
    'ㅖ': { box:{w:64,h:100}, strokes:[{d:'M18,6 L18,94'}, {d:'M18,38 L48,38'}, {d:'M18,66 L48,66'}, {d:'M48,6 L48,94'}] },
    // 모음 — 수평(상하 결합)
    'ㅗ': { box:{w:100,h:58}, strokes:[{d:'M6,40 L94,40'}, {d:'M50,12 L50,40'}] },
    'ㅛ': { box:{w:100,h:58}, strokes:[{d:'M6,44 L94,44'}, {d:'M36,16 L36,44'}, {d:'M64,16 L64,44'}] },
    'ㅜ': { box:{w:100,h:58}, strokes:[{d:'M6,18 L94,18'}, {d:'M50,18 L50,46'}] },
    'ㅠ': { box:{w:100,h:58}, strokes:[{d:'M6,16 L94,16'}, {d:'M36,16 L36,44'}, {d:'M64,16 L64,44'}] },
    'ㅡ': { box:{w:100,h:24}, strokes:[{d:'M6,12 L94,12'}] },
  };

  // 자모 분해용
  const CHO  = ['ㄱ','ㄲ','ㄴ','ㄷ','ㄸ','ㄹ','ㅁ','ㅂ','ㅃ','ㅅ','ㅆ','ㅇ','ㅈ','ㅉ','ㅊ','ㅋ','ㅌ','ㅍ','ㅎ'];
  const JUNG = ['ㅏ','ㅐ','ㅑ','ㅒ','ㅓ','ㅔ','ㅕ','ㅖ','ㅗ','ㅘ','ㅙ','ㅚ','ㅛ','ㅜ','ㅝ','ㅞ','ㅟ','ㅠ','ㅡ','ㅢ','ㅣ'];
  const JONG = [null,'ㄱ','ㄲ','ㄳ','ㄴ','ㄵ','ㄶ','ㄷ','ㄹ','ㄺ','ㄻ','ㄼ','ㄽ','ㄾ','ㄿ','ㅀ','ㅁ','ㅂ','ㅄ','ㅅ','ㅆ','ㅇ','ㅈ','ㅊ','ㅋ','ㅌ','ㅍ','ㅎ'];
  // 겹자모 → 기본 자모로 정규화
  const CHO_NORM  = {'ㄲ':'ㄱ','ㄸ':'ㄷ','ㅃ':'ㅂ','ㅆ':'ㅅ','ㅉ':'ㅈ'};
  // 혼합형 합성모음: [가로요소(아래), 세로요소(우측)]
  const V_MIXED = {
    'ㅘ': ['ㅗ','ㅏ'], 'ㅙ': ['ㅗ','ㅐ'], 'ㅚ': ['ㅗ','ㅣ'],
    'ㅝ': ['ㅜ','ㅓ'], 'ㅞ': ['ㅜ','ㅔ'], 'ㅟ': ['ㅜ','ㅣ'],
    'ㅢ': ['ㅡ','ㅣ'],
  };
  const JONG_NORM = {'ㄲ':'ㄱ','ㄳ':'ㄱ','ㄵ':'ㄴ','ㄶ':'ㄴ',
                     'ㄺ':'ㄹ','ㄻ':'ㄹ','ㄼ':'ㄹ','ㄽ':'ㄹ','ㄾ':'ㄹ','ㄿ':'ㄹ','ㅀ':'ㄹ',
                     'ㅄ':'ㅂ','ㅆ':'ㅅ'};
  const HORIZ_V = new Set(['ㅗ','ㅛ','ㅜ','ㅠ','ㅡ']);
  const GAP = 8;

  function jamoOf(ch) { return JAMO[ch] || JAMO['ㅇ']; }

  // 자모의 배치된 획 목록을 누적. offX/offY 평행이동만(자모별 스케일 없음).
  function place(dst, jamo, offX, offY) {
    jamo.strokes.forEach(function (s) {
      dst.push({ d: s.d, closed: !!s.closed,
                 offX: offX + (s.dx || 0), offY: offY + (s.dy || 0) });
    });
  }

  // 쌍자음 → 기본 자음 2개를 나란히. (ㄲㄸㅃㅆㅉ)
  const DOUBLE = { 'ㄲ':'ㄱ', 'ㄸ':'ㄷ', 'ㅃ':'ㅂ', 'ㅆ':'ㅅ', 'ㅉ':'ㅈ' };
  const DGAP = 10;
  function doubledJamo(baseCh) {
    const base = jamoOf(baseCh);
    const bw = base.box.w, bh = base.box.h;
    const strokes = [];
    base.strokes.forEach(function (s) { strokes.push({ d: s.d, closed: s.closed, dx: 0,         dy: 0 }); });
    base.strokes.forEach(function (s) { strokes.push({ d: s.d, closed: s.closed, dx: bw + DGAP, dy: 0 }); });
    return { box: { w: bw * 2 + DGAP, h: bh }, strokes: strokes };
  }
  // 쌍자음이면 2개 배치, 아니면 정규화 후 단일 자모.
  function resolveJamo(raw, normMap) {
    if (DOUBLE[raw]) return doubledJamo(DOUBLE[raw]);
    return jamoOf(normMap[raw] || raw);
  }

  // 한글 음절(가-힣) 또는 단일 자모 → 합성된 곡선 레이아웃
  // 반환: { strokes:[{d, closed, offX, offY}], w, h }
  function composeChar(ch) {
    // 단일 자모(자음/모음 탭)
    if (JAMO[ch]) {
      const j = JAMO[ch];
      const out = [];
      place(out, j, 0, 0);
      return { strokes: out, w: j.box.w, h: j.box.h };
    }
    // 단독 쌍자음
    if (DOUBLE[ch]) {
      const dj = doubledJamo(DOUBLE[ch]);
      const out = [];
      place(out, dj, 0, 0);
      return { strokes: out, w: dj.box.w, h: dj.box.h };
    }
    const code = ch.charCodeAt(0) - 0xAC00;
    if (code < 0 || code > 11171) {  // 한글 음절 아님 → ㅇ 폴백
      return composeChar('ㅇ');
    }
    const jongIdx = code % 28;
    const jungIdx = Math.floor(code / 28) % 21;
    const choIdx  = Math.floor(code / 28 / 21);
    const jungCh = JUNG[jungIdx];
    const jongRaw = JONG[jongIdx];

    const cho  = resolveJamo(CHO[choIdx], CHO_NORM);    // 쌍자음(ㄲㄸㅃㅆㅉ)은 2개 배치
    const jung = jamoOf(jungCh);
    const jong = jongRaw ? resolveJamo(jongRaw, JONG_NORM) : null;
    const out = [];
    let w, h;

    if (V_MIXED[jungCh]) {
      // 혼합형 합성모음: 초성 좌상단 / 가로요소 아래 / 세로요소 우측(전체 높이) / 받침 아래
      const hv = jamoOf(V_MIXED[jungCh][0]);   // ㅗ/ㅜ/ㅡ
      const vv = jamoOf(V_MIXED[jungCh][1]);   // ㅏ/ㅓ/ㅣ/ㅐ/ㅔ
      const leftW = Math.max(cho.box.w, hv.box.w);
      const colH = cho.box.h + GAP + hv.box.h;
      place(out, cho, (leftW - cho.box.w) / 2, 0);
      place(out, hv,  (leftW - hv.box.w) / 2,  cho.box.h + GAP);
      place(out, vv,  leftW + GAP,             (colH - vv.box.h) / 2);
      w = leftW + GAP + vv.box.w;
      h = colH;
      if (jong) {
        const jongY = h + GAP;
        place(out, jong, (w - jong.box.w) / 2, jongY);
        h = jongY + jong.box.h;
      }
    } else if (HORIZ_V.has(jungCh)) {
      // 수평 모음: 초성 위 / 중성 아래 / 받침 더 아래
      w = Math.max(cho.box.w, jung.box.w, jong ? jong.box.w : 0);
      place(out, cho,  (w - cho.box.w) / 2,  0);
      const jungY = cho.box.h + GAP;
      place(out, jung, (w - jung.box.w) / 2, jungY);
      h = jungY + jung.box.h;
      if (jong) {
        const jongY = h + GAP;
        place(out, jong, (w - jong.box.w) / 2, jongY);
        h = jongY + jong.box.h;
      }
    } else {
      // 수직 모음: 초성 왼 / 중성 오른 / 받침 아래(전체 폭)
      const topH = Math.max(cho.box.h, jung.box.h);
      place(out, cho,  0,                  (topH - cho.box.h) / 2);
      place(out, jung, cho.box.w + GAP,    (topH - jung.box.h) / 2);
      w = cho.box.w + GAP + jung.box.w;
      h = topH;
      if (jong) {
        const jongY = topH + GAP;
        place(out, jong, (w - jong.box.w) / 2, jongY);
        h = jongY + jong.box.h;
      }
    }
    return { strokes: out, w: w, h: h };
  }

  // Phaser 각도(0°=위, 90°=오른쪽)로 접선 방향을 변환. dx,dy 는 화면좌표(y 아래).
  function tangentAngle(dx, dy) {
    return (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360;
  }

  // 한 획을 따라 자동차 주차 자리를 균등 샘플링.
  //   measurer: { getTotalLength(), getPointAtLength(len) -> {x,y} }  (로컬 좌표)
  //   opts: { closed, spacing }
  // 반환: [{ x, y, angle }]  (로컬 좌표, 회전각은 Phaser 기준)
  function sampleStroke(measurer, opts) {
    const closed = !!opts.closed;
    const spacing = opts.spacing;
    const L = measurer.getTotalLength();
    if (L <= 0) {
      const p = measurer.getPointAtLength(0);
      return [{ x: p.x, y: p.y, angle: 0 }];
    }
    let n;
    if (closed) n = Math.max(3, Math.round(L / spacing));
    else        n = Math.max(1, Math.round(L / spacing) + 1);

    const eps = Math.min(0.5, L * 0.01);
    const out = [];
    for (let i = 0; i < n; i++) {
      let len;
      if (closed)      len = (i / n) * L;                  // 끝점 중복 없음 → 꼬리물기
      else if (n === 1) len = L / 2;
      else             len = (i / (n - 1)) * L;            // 양 끝점 포함

      const p = measurer.getPointAtLength(len);
      // 접선: 앞뒤 eps 지점 차분
      let la = len - eps, lb = len + eps;
      if (closed) { la = (la + L) % L; lb = lb % L; }
      else        { la = Math.max(0, la); lb = Math.min(L, lb); }
      const pa = measurer.getPointAtLength(la);
      const pb = measurer.getPointAtLength(lb);
      out.push({ x: p.x, y: p.y, angle: tangentAngle(pb.x - pa.x, pb.y - pa.y) });
    }
    return out;
  }

  // 획이 만나는 지점(ㅌ의 T자 모서리 등)에서 자동차가 겹쳐 놓이지 않도록,
  // 서로 minDist 보다 가까운 주차 자리는 하나로 합친다 → 끊김·겹침 없이 이어지는 한 줄.
  function dedupeSlots(slots, minDist) {
    const out = [];
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      let dup = false;
      for (let j = 0; j < out.length; j++) {
        const dx = out[j].x - s.x, dy = out[j].y - s.y;
        if (dx * dx + dy * dy < minDist * minDist) { dup = true; break; }
      }
      if (!dup) out.push(s);
    }
    return out;
  }

  return {
    JAMO: JAMO,
    composeChar: composeChar,
    sampleStroke: sampleStroke,
    dedupeSlots: dedupeSlots,
    tangentAngle: tangentAngle,
    _internals: { HORIZ_V: HORIZ_V, GAP: GAP },
  };
});
