# hangul_car 곡선 자모 레이아웃 설계

날짜: 2026-06-21

## 배경 / 문제

`hangul_car` 는 아이가 단어를 입력하면 그 글자 모양대로 주차장이 생기고,
자동차를 드래그해 한글을 완성하는 Phaser 2D 웹게임이다.

현재 글자 표현이 **정수 격자에 갇혀** 있어 ㅇ·ㅎ·ㄹ·ㅅ 같은 곡선이 계단처럼 각져 보인다.
원인은 자모 정의가 격자 셀(`path`/`strokes`/`circle`) 기반이고,
획 좌표를 `Math.round` 로 정수 격자에 스냅하기 때문이다 (`index.html` `_jamoDef`).

목표: **곡선을 자유롭게 표현**. Unity 같은 엔진 전환 없이 동일 웹/Phaser 스택에서 해결한다.
(엔진의 한계가 아니라 배치 알고리즘의 한계였음.)

## 핵심 통찰

다운스트림(드래그·주차·승리판정·오디오·UI)은 전부 `slots` 배열의 `{x, y, angle}` 픽셀
좌표만 소비한다. 격자(rows/cols/cs/cellAngle)는 그 좌표를 만드는 중간 단계일 뿐.
→ **이 중간 단계만 곡선 샘플러로 교체**하면 나머지는 무변경.

## 설계

### 1. 데이터 모델 — 자모를 SVG path 로 재정의 (`layout.js`)

각 자모를 자기 바운딩 박스(`box:{w,h}`, 연속 단위) 안의 **획 목록**으로 정의:

```js
'ㅇ': { box:{w:76,h:76}, strokes:[ { d:"M8,38 A30,30 0 1 1 68,38 A30,30 0 1 1 8,38 Z", closed:true } ] }
'ㅏ': { box:{w:58,h:100}, strokes:[ { d:"M18,6 L18,94" }, { d:"M18,50 L52,50" } ] }
```

- `closed:true` = ㅇ·ㅁ처럼 시작↔끝이 이어지는 루프.
- 곡선은 SVG `C`(베지어)/`A`(원호)/`Q` 로 자유 표현.
- 자음 14 + 모음 10 전수 작성.

### 2. 샘플링 엔진 (신규 핵심, 순수 함수)

`sampleStroke(measurer, { closed, spacing })`:
- `measurer` 는 `{ getTotalLength(), getPointAtLength(len) -> {x,y} }` 인터페이스.
  브라우저에서는 오프스크린 `<path>` 엘리먼트, 테스트에서는 해석적 도형(원/직선)을 주입.
- 획 길이에 비례해 자동차 대수 배분 + **호 길이 균등 간격** 샘플.
- 각 차 각도 = 그 지점 **접선**(앞뒤 ε 지점 차분), Phaser 각도계(0°=위,90°=오른쪽).
- **닫힌 획**: 위치 `i/n * L` (i=0..n-1, 끝점 중복 없음) → 첫 차 꼬리 ↔ 마지막 차 머리가
  맞물리는 꼬리물기 루프. 열린 획: 양 끝점 포함 `i/(n-1) * L`.

### 3. 음절 조합 — 연속 좌표 (`composeChar`)

기존 초성/중성/종성 배치 규칙 유지(수평모음=위아래, 수직모음=좌우, 받침=아래),
단 격자 셀 누적 대신 각 자모 박스를 **평행이동**으로 합성(자모별 스케일 없음 →
원은 원으로 유지). 출력: `{ strokes:[{d, closed, offX, offY}], w, h }`.

### 4. 렌더러 연결 (`index.html`)

`_makeLot` 계열을 단일 경로로 통합:
1. `composeChar(ch)` → 합성 박스(w,h).
2. 박스를 주차장 영역에 맞춰 **균일 스케일** s 계산(원 보존).
3. 자동차 간격(px) → 단위 간격 = `carSpacingPx / s`.
4. 각 획: 오프스크린 path 로 `sampleStroke` → 로컬 점 + offX/offY → 균일 스케일·원점 → 픽셀.
5. 기존 `slots.push({x,y,angle,...})` + 슬롯 그리기/주차/승리 로직 그대로.

제거: `Math.round` 격자 스냅, `cellAngle`, rows/cols/cs 격자 체계, 구 `CHARS`/`_jamoDef`/
`_syllableDef`/`_buildSnakePath`/`_makePathLot`/`_makeStrokeLot`/`_makeCircleLot`.

### 5. 검증

- 헤드리스(node:test): `sampleStroke` 단위 테스트 — 균등 간격, 닫힌 루프 연속성
  (첫↔끝 간격 ≈ 일반 간격), 접선 각도 단조 회전, 대수 보존. `composeChar` 분해/배치 검증.
- 시각: 샘플 점을 SVG 로 렌더해 자모 형태 자체 확인. (가능 시 브라우저 스크린샷.)

### 범위 밖 (무변경)

자동차 SVG 디자인, 오디오/TTS, 단어입력 UI, 드래그·승리 연출, Docker 서비스 구조
(단, `layout.js` 를 정적 파일로 추가하므로 Dockerfile 에 COPY 한 줄 + index.html 에
`<script src>` 한 줄 추가).
