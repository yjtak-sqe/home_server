# Animal Quiz — 설계 문서

날짜: 2026-06-21  
상태: 확정

## 개요

유아 대상 동물 사진 말하기 퀴즈 웹앱. 동물 사진을 보여주고 마이크로 이름을 말하면 음성 인식 후 정답을 판별한다. PoC 단계로 동물 100종 기준.

## 아키텍처

### 컨테이너 구성

| 서비스 | 포트 | 역할 |
|--------|------|------|
| `animal-quiz` | 8094 (외부 노출) | FastAPI: 정적 파일 서빙 + Unsplash 이미지 프록시 + STT 연동 API |
| `animal-stt` | 8095 (내부 전용, expose만) | faster-whisper base 모델 STT 서버 |

`animal-stt`는 Docker 내부 네트워크로만 통신. 브라우저에서 직접 접근 불가.

### 통신 흐름

```
브라우저
  → GET /         → animal-quiz (HTML/JS 서빙)
  → GET /image    → animal-quiz → Unsplash API (프록시)
  → POST /transcribe → animal-quiz → animal-stt:8095 (내부)
```

## 서비스 상세

### animal-stt (포트 8095)

- 베이스 이미지: `python:3.11-slim`
- 패키지: `faster-whisper`, `fastapi`, `uvicorn`, `python-multipart`
- 모델: `base` (약 500MB RAM, 한국어 단어 인식 충분)
- 엔드포인트: `POST /transcribe` — WAV/WebM 오디오 → `{"text": "사자"}`
- 언어 고정: `ko` (한국어)

### animal-quiz (포트 8094)

- 베이스 이미지: `python:3.11-slim`
- 패키지: `fastapi`, `uvicorn`, `httpx`
- 엔드포인트:
  - `GET /` — index.html 서빙
  - `GET /api/image?animal=lion` — Unsplash API 프록시 (CORS 우회)
  - `POST /api/transcribe` — 오디오 수신 → animal-stt로 전달 → 텍스트 반환
  - `GET /api/animals` — 동물 100종 목록 반환 (한국어 이름 + 영어 검색키워드)

## 프론트엔드

단일 `index.html` + 인라인 JS/CSS. 외부 라이브러리 없음.

### 화면 구성

**① 설정 화면**
- 타이머 선택: 5 / 10 / 15 / 30초 (기본: 10초)
- 문제 수 선택: 10 / 20 / 50개 (기본: 10개)
- 게임 시작 버튼

**② 퀴즈 화면**
- 상단: 진행 현황 (n / 전체), 타이머 (초 단위 카운트다운, 빨간색 경고)
- 중앙: Unsplash 동물 사진 (실제 사진, 프록시로 서빙)
- 하단: 자동 마이크 녹음 표시 + 음성 파형 애니메이션
- 타이머와 동시에 마이크 자동 시작 (MediaRecorder API)
- 녹음 완료 시 자동으로 `/api/transcribe` POST

**③ 결과 화면**
- 정답: 🎉 "정답이에요!" (초록 테마)
- 1차 오답: 🔄 "한 번 더!" (주황 테마) → 즉시 재녹음 시작
- 2차 오답: 정답 공개 (동물 이름 + 사진) → "다음 문제" 버튼

### 디자인
- 밝은 파스텔 계열 배경 (화면별 다른 색조)
- 유아 친화적 큰 폰트, 큰 사진 영역
- 화면 전환 애니메이션

## 데이터

### 동물 목록 (100종, 일부 예시)

```json
[
  {"ko": "사자", "en": "lion"},
  {"ko": "호랑이", "en": "tiger"},
  {"ko": "코끼리", "en": "elephant"},
  ...
]
```

JS 파일 또는 FastAPI에서 JSON으로 제공.

## 정답 판별 로직

```
인식된 텍스트.includes(정답 단어) → 정답
```

예: 인식 = "사자야" → "사자" 포함 → ✅  
예: 인식 = "호나이" → "호랑이" 미포함 → ❌ (PoC 단계, 유사도 판별 미구현)

## 환경 설정

- Unsplash API 키: `docker-compose.yml` 환경변수 `UNSPLASH_ACCESS_KEY`
- animal-stt URL: `animal-quiz` 컨테이너 환경변수 `STT_URL=http://animal-stt:8095`

## 파일 구조

```
animal_quiz/
├── Dockerfile
├── main.py          # FastAPI 앱 (정적 서빙 + API)
├── animals.py       # 동물 100종 데이터
└── static/
    └── index.html   # 전체 프론트엔드

animal_stt/
├── Dockerfile
└── main.py          # faster-whisper STT 서버
```

## docker-compose 추가 내용

```yaml
animal-stt:
  build: ./animal_stt
  expose:
    - "8095"
  restart: unless-stopped

animal-quiz:
  build: ./animal_quiz
  ports:
    - "8094:8094"
  environment:
    - UNSPLASH_ACCESS_KEY=${UNSPLASH_ACCESS_KEY}
    - STT_URL=http://animal-stt:8095
  depends_on:
    - animal-stt
  restart: unless-stopped
```

## PoC 범위 제외

- 음성 유사도 판별 (발음 오류 허용)
- 점수 저장 / 리더보드
- 사용자 계정
- 오프라인 동작
