# Animal Quiz 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 동물 사진을 보고 마이크로 이름을 말하면 정답을 판별하는 유아용 퀴즈 웹앱 제작

**Architecture:** FastAPI(animal-quiz, 포트 8096)가 정적 HTML 서빙 + Unsplash 이미지 프록시 + STT 연동을 담당. faster-whisper STT 서버(animal-stt)는 Docker 내부 네트워크 전용으로 외부 노출 없음. 브라우저 MediaRecorder API로 4초 음성 녹음 후 자동 제출.

**Tech Stack:** Python 3.11, FastAPI, uvicorn, httpx, faster-whisper, ffmpeg, HTML/CSS/JS (외부 라이브러리 없음)

---

## 파일 구조

```
animal_stt/
├── Dockerfile          # python:3.11-slim + faster-whisper + ffmpeg
└── main.py             # POST /transcribe → {"text": "..."}

animal_quiz/
├── Dockerfile          # python:3.11-slim + fastapi + httpx
├── main.py             # FastAPI: 정적 서빙 + /api/image + /api/transcribe + /api/animals
├── animals.py          # 동물 100종 데이터 [{"ko": "사자", "en": "lion"}, ...]
└── static/
    └── index.html      # 전체 프론트엔드 (설정/퀴즈/결과 화면 + JS 로직)

docker-compose.yml      # animal-stt, animal-quiz 서비스 추가
.env                    # UNSPLASH_ACCESS_KEY (이미 존재)
```

---

## Task 1: animal-stt 서버 (faster-whisper STT)

**Files:**
- Create: `animal_stt/main.py`
- Create: `animal_stt/Dockerfile`

- [ ] **Step 1: animal_stt 디렉토리 생성**

```bash
mkdir -p /home/tak/home_server/animal_stt
```

- [ ] **Step 2: main.py 작성**

```python
# animal_stt/main.py
import io
import tempfile
import os
from fastapi import FastAPI, UploadFile, File, HTTPException
from faster_whisper import WhisperModel

app = FastAPI()
model = WhisperModel("base", device="cpu", compute_type="int8")

@app.post("/transcribe")
async def transcribe(audio: UploadFile = File(...)):
    data = await audio.read()
    if not data:
        raise HTTPException(400, "빈 오디오 파일")
    suffix = ".webm" if audio.content_type and "webm" in audio.content_type else ".wav"
    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as f:
        f.write(data)
        tmp_path = f.name
    try:
        segments, _ = model.transcribe(tmp_path, language="ko", beam_size=1)
        text = "".join(s.text for s in segments).strip()
    finally:
        os.unlink(tmp_path)
    return {"text": text}

@app.get("/health")
def health():
    return {"status": "ok"}
```

- [ ] **Step 3: Dockerfile 작성**

```dockerfile
# animal_stt/Dockerfile
FROM python:3.11-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
        ffmpeg \
    && rm -rf /var/lib/apt/lists/*

RUN pip install --no-cache-dir \
    faster-whisper \
    fastapi \
    "uvicorn[standard]" \
    python-multipart

# 모델 미리 다운로드 (빌드 시 캐시)
RUN python -c "from faster_whisper import WhisperModel; WhisperModel('base', device='cpu', compute_type='int8')"

WORKDIR /app
COPY main.py /app/main.py

EXPOSE 8095
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8095"]
```

- [ ] **Step 4: 로컬 빌드 테스트**

```bash
cd /home/tak/home_server
docker build -t animal-stt-test ./animal_stt
```

Expected: 빌드 성공, 모델 다운로드 완료 (시간 걸림)

- [ ] **Step 5: STT 서버 동작 확인**

```bash
docker run -d --name stt-test -p 8095:8095 animal-stt-test
sleep 5
# 기존 test.wav로 테스트
curl -s -X POST http://localhost:8095/transcribe \
  -F "audio=@/home/tak/home_server/test.wav" | python3 -m json.tool
docker stop stt-test && docker rm stt-test
```

Expected: `{"text": "..."}` 형태의 응답 (빈 텍스트여도 서버가 동작하면 OK)

- [ ] **Step 6: 커밋**

```bash
git add animal_stt/
git commit -m "feat(animal-stt): faster-whisper STT 서버 추가"
```

---

## Task 2: animals.py — 동물 100종 데이터

**Files:**
- Create: `animal_quiz/animals.py`

- [ ] **Step 1: animal_quiz 디렉토리 및 animals.py 생성**

```bash
mkdir -p /home/tak/home_server/animal_quiz/static
```

```python
# animal_quiz/animals.py
ANIMALS = [
    {"ko": "강아지",   "en": "puppy dog"},
    {"ko": "고양이",   "en": "cat"},
    {"ko": "토끼",     "en": "rabbit"},
    {"ko": "햄스터",   "en": "hamster"},
    {"ko": "기니피그", "en": "guinea pig"},
    {"ko": "사자",     "en": "lion"},
    {"ko": "호랑이",   "en": "tiger"},
    {"ko": "표범",     "en": "leopard"},
    {"ko": "치타",     "en": "cheetah"},
    {"ko": "재규어",   "en": "jaguar"},
    {"ko": "코끼리",   "en": "elephant"},
    {"ko": "기린",     "en": "giraffe"},
    {"ko": "하마",     "en": "hippopotamus"},
    {"ko": "코뿔소",   "en": "rhinoceros"},
    {"ko": "얼룩말",   "en": "zebra"},
    {"ko": "원숭이",   "en": "monkey"},
    {"ko": "고릴라",   "en": "gorilla"},
    {"ko": "침팬지",   "en": "chimpanzee"},
    {"ko": "오랑우탄", "en": "orangutan"},
    {"ko": "곰",       "en": "bear"},
    {"ko": "판다",     "en": "panda"},
    {"ko": "북극곰",   "en": "polar bear"},
    {"ko": "코알라",   "en": "koala"},
    {"ko": "늑대",     "en": "wolf"},
    {"ko": "여우",     "en": "fox"},
    {"ko": "너구리",   "en": "raccoon"},
    {"ko": "다람쥐",   "en": "squirrel"},
    {"ko": "비버",     "en": "beaver"},
    {"ko": "돼지",     "en": "pig"},
    {"ko": "소",       "en": "cow"},
    {"ko": "말",       "en": "horse"},
    {"ko": "양",       "en": "sheep"},
    {"ko": "염소",     "en": "goat"},
    {"ko": "당나귀",   "en": "donkey"},
    {"ko": "닭",       "en": "chicken"},
    {"ko": "오리",     "en": "duck"},
    {"ko": "거위",     "en": "goose"},
    {"ko": "칠면조",   "en": "turkey"},
    {"ko": "독수리",   "en": "eagle"},
    {"ko": "부엉이",   "en": "owl"},
    {"ko": "앵무새",   "en": "parrot"},
    {"ko": "펭귄",     "en": "penguin"},
    {"ko": "플라밍고", "en": "flamingo"},
    {"ko": "공작",     "en": "peacock"},
    {"ko": "타조",     "en": "ostrich"},
    {"ko": "악어",     "en": "crocodile"},
    {"ko": "거북이",   "en": "turtle"},
    {"ko": "도마뱀",   "en": "lizard"},
    {"ko": "카멜레온", "en": "chameleon"},
    {"ko": "뱀",       "en": "snake"},
    {"ko": "개구리",   "en": "frog"},
    {"ko": "두꺼비",   "en": "toad"},
    {"ko": "상어",     "en": "shark"},
    {"ko": "고래",     "en": "whale"},
    {"ko": "돌고래",   "en": "dolphin"},
    {"ko": "물개",     "en": "seal"},
    {"ko": "해마",     "en": "seahorse"},
    {"ko": "문어",     "en": "octopus"},
    {"ko": "오징어",   "en": "squid"},
    {"ko": "게",       "en": "crab"},
    {"ko": "캥거루",   "en": "kangaroo"},
    {"ko": "낙타",     "en": "camel"},
    {"ko": "라마",     "en": "llama"},
    {"ko": "알파카",   "en": "alpaca"},
    {"ko": "미어캣",   "en": "meerkat"},
    {"ko": "하이에나", "en": "hyena"},
    {"ko": "수달",     "en": "otter"},
    {"ko": "나무늘보", "en": "sloth"},
    {"ko": "고슴도치", "en": "hedgehog"},
    {"ko": "박쥐",     "en": "bat"},
    {"ko": "사슴",     "en": "deer"},
    {"ko": "순록",     "en": "reindeer"},
    {"ko": "버팔로",   "en": "buffalo"},
    {"ko": "해달",     "en": "sea otter"},
    {"ko": "범고래",   "en": "orca"},
    {"ko": "가오리",   "en": "stingray"},
    {"ko": "해파리",   "en": "jellyfish"},
    {"ko": "불가사리", "en": "starfish"},
    {"ko": "랍스터",   "en": "lobster"},
    {"ko": "황새",     "en": "stork"},
    {"ko": "두루미",   "en": "crane bird"},
    {"ko": "까마귀",   "en": "crow"},
    {"ko": "참새",     "en": "sparrow"},
    {"ko": "까치",     "en": "magpie"},
    {"ko": "제비",     "en": "swallow bird"},
    {"ko": "딱따구리", "en": "woodpecker"},
    {"ko": "펠리컨",   "en": "pelican"},
    {"ko": "아르마딜로","en": "armadillo"},
    {"ko": "개미핥기", "en": "anteater"},
    {"ko": "두더지",   "en": "mole animal"},
    {"ko": "족제비",   "en": "weasel"},
    {"ko": "오소리",   "en": "badger"},
    {"ko": "스컹크",   "en": "skunk"},
    {"ko": "미국너구리","en": "raccoon"},
    {"ko": "퓨마",     "en": "puma"},
    {"ko": "들소",     "en": "bison"},
    {"ko": "야크",     "en": "yak"},
    {"ko": "망아지",   "en": "foal horse"},
    {"ko": "송아지",   "en": "calf cow"},
]
```

- [ ] **Step 2: 커밋**

```bash
git add animal_quiz/animals.py
git commit -m "feat(animal-quiz): 동물 100종 데이터 추가"
```

---

## Task 3: animal-quiz FastAPI 백엔드

**Files:**
- Create: `animal_quiz/main.py`
- Create: `animal_quiz/Dockerfile`

- [ ] **Step 1: main.py 작성**

```python
# animal_quiz/main.py
import os
import httpx
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from animals import ANIMALS

app = FastAPI()

UNSPLASH_KEY = os.environ["UNSPLASH_ACCESS_KEY"]
STT_URL = os.environ.get("STT_URL", "http://animal-stt:8095")

@app.get("/api/animals")
def get_animals():
    return ANIMALS

@app.get("/api/image")
async def get_image(animal: str):
    url = "https://api.unsplash.com/photos/random"
    params = {"query": animal, "orientation": "squarish"}
    headers = {"Authorization": f"Client-ID {UNSPLASH_KEY}"}
    async with httpx.AsyncClient(timeout=10) as client:
        resp = await client.get(url, params=params, headers=headers)
    if resp.status_code != 200:
        raise HTTPException(502, f"Unsplash 오류: {resp.status_code}")
    data = resp.json()
    img_url = data["urls"]["regular"]
    async with httpx.AsyncClient(timeout=15) as client:
        img_resp = await client.get(img_url)
    return img_resp.content, img_resp.headers.get("content-type", "image/jpeg")

@app.post("/api/transcribe")
async def transcribe(audio: UploadFile = File(...)):
    data = await audio.read()
    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.post(
            f"{STT_URL}/transcribe",
            files={"audio": (audio.filename or "audio.webm", data, audio.content_type or "audio/webm")},
        )
    if resp.status_code != 200:
        raise HTTPException(502, "STT 서버 오류")
    return resp.json()

app.mount("/", StaticFiles(directory="static", html=True), name="static")
```

이미지 프록시는 바이너리 응답을 직접 반환해야 하므로 수정:

```python
# animal_quiz/main.py  (get_image 수정본)
from fastapi.responses import Response

@app.get("/api/image")
async def get_image(animal: str):
    url = "https://api.unsplash.com/photos/random"
    params = {"query": animal, "orientation": "squarish"}
    headers = {"Authorization": f"Client-ID {UNSPLASH_KEY}"}
    async with httpx.AsyncClient(timeout=10) as client:
        resp = await client.get(url, params=params, headers=headers)
    if resp.status_code != 200:
        raise HTTPException(502, f"Unsplash 오류: {resp.status_code}")
    img_url = resp.json()["urls"]["regular"]
    async with httpx.AsyncClient(timeout=15) as client:
        img_resp = await client.get(img_url)
    return Response(
        content=img_resp.content,
        media_type=img_resp.headers.get("content-type", "image/jpeg"),
    )
```

최종 `main.py` (두 버전 합쳐서 작성):

```python
# animal_quiz/main.py
import os
import httpx
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import Response
from animals import ANIMALS

app = FastAPI()

UNSPLASH_KEY = os.environ["UNSPLASH_ACCESS_KEY"]
STT_URL = os.environ.get("STT_URL", "http://animal-stt:8095")

@app.get("/api/animals")
def get_animals():
    return ANIMALS

@app.get("/api/image")
async def get_image(animal: str):
    async with httpx.AsyncClient(timeout=10) as client:
        resp = await client.get(
            "https://api.unsplash.com/photos/random",
            params={"query": animal, "orientation": "squarish"},
            headers={"Authorization": f"Client-ID {UNSPLASH_KEY}"},
        )
    if resp.status_code != 200:
        raise HTTPException(502, f"Unsplash 오류: {resp.status_code}")
    img_url = resp.json()["urls"]["regular"]
    async with httpx.AsyncClient(timeout=15) as client:
        img_resp = await client.get(img_url)
    return Response(
        content=img_resp.content,
        media_type=img_resp.headers.get("content-type", "image/jpeg"),
    )

@app.post("/api/transcribe")
async def transcribe(audio: UploadFile = File(...)):
    data = await audio.read()
    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.post(
            f"{STT_URL}/transcribe",
            files={"audio": (audio.filename or "audio.webm", data, audio.content_type or "audio/webm")},
        )
    if resp.status_code != 200:
        raise HTTPException(502, "STT 서버 오류")
    return resp.json()

app.mount("/", StaticFiles(directory="static", html=True), name="static")
```

- [ ] **Step 2: Dockerfile 작성**

```dockerfile
# animal_quiz/Dockerfile
FROM python:3.11-slim

RUN pip install --no-cache-dir \
    fastapi \
    "uvicorn[standard]" \
    httpx \
    python-multipart

WORKDIR /app
COPY main.py animals.py /app/
COPY static/ /app/static/

EXPOSE 8096
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8096"]
```

- [ ] **Step 3: 임시 index.html 생성 (빌드 테스트용)**

```bash
echo "<h1>Animal Quiz</h1>" > /home/tak/home_server/animal_quiz/static/index.html
```

- [ ] **Step 4: 백엔드 빌드 테스트**

```bash
cd /home/tak/home_server
docker build -t animal-quiz-test ./animal_quiz
```

Expected: 빌드 성공

- [ ] **Step 5: 커밋**

```bash
git add animal_quiz/main.py animal_quiz/Dockerfile animal_quiz/animals.py animal_quiz/static/index.html
git commit -m "feat(animal-quiz): FastAPI 백엔드 및 Dockerfile 추가"
```

---

## Task 4: 프론트엔드 index.html

**Files:**
- Modify: `animal_quiz/static/index.html`

- [ ] **Step 1: index.html 전체 작성**

```html
<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>동물 말하기 퀴즈</title>
<style>
* { margin: 0; padding: 0; box-sizing: border-box; }
body {
  font-family: "Malgun Gothic", "Apple SD Gothic Neo", sans-serif;
  background: linear-gradient(135deg, #fff9f0, #ffeedd);
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
}
.screen { display: none; width: 100%; max-width: 480px; padding: 24px; }
.screen.active { display: block; }

/* ── 설정 화면 ── */
#screen-setup {
  background: white;
  border-radius: 24px;
  box-shadow: 0 8px 32px rgba(0,0,0,0.1);
  padding: 32px 28px;
  text-align: center;
}
#screen-setup h1 { font-size: 26px; color: #333; margin-bottom: 6px; }
#screen-setup .subtitle { color: #888; font-size: 14px; margin-bottom: 28px; }
.setting-group { background: #f8f8f8; border-radius: 14px; padding: 16px; margin-bottom: 16px; text-align: left; }
.setting-group label { font-size: 13px; color: #666; display: block; margin-bottom: 10px; font-weight: bold; }
.chips { display: flex; gap: 8px; flex-wrap: wrap; }
.chip {
  background: #eee; border-radius: 20px; padding: 7px 16px;
  font-size: 14px; color: #666; cursor: pointer; border: 2px solid transparent;
  transition: all 0.15s;
}
.chip.selected { background: #ff9500; color: white; border-color: #ff9500; }
#btn-start {
  width: 100%; padding: 16px; border-radius: 14px; border: none;
  background: #ff9500; color: white; font-size: 18px; font-weight: bold;
  cursor: pointer; margin-top: 8px;
  transition: background 0.15s;
}
#btn-start:hover { background: #e08800; }

/* ── 퀴즈 화면 ── */
#screen-quiz {
  background: white;
  border-radius: 24px;
  box-shadow: 0 8px 32px rgba(0,0,0,0.1);
  padding: 24px;
  text-align: center;
}
.quiz-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
.progress { font-size: 14px; color: #888; background: #f0f0f0; padding: 4px 14px; border-radius: 20px; }
.timer {
  font-size: 15px; font-weight: bold; padding: 4px 16px;
  border-radius: 20px; background: #ff6b35; color: white;
  min-width: 64px; text-align: center;
}
.timer.warning { background: #ff2020; }
.animal-image {
  width: 100%; aspect-ratio: 1;
  border-radius: 18px; object-fit: cover;
  background: #f0f0f0;
  margin-bottom: 16px;
  border: 2px solid #eee;
}
.animal-image.loading { animation: pulse 1.2s infinite; }
@keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.5} }
.mic-status {
  border-radius: 12px; padding: 12px; font-size: 15px; font-weight: bold;
  color: white; background: #ff4757; margin-bottom: 12px;
}
.mic-status.thinking { background: #1e90ff; }
.mic-status.done { background: #2ed573; }
.waveform { display: flex; align-items: center; justify-content: center; gap: 3px; height: 28px; margin-bottom: 8px; }
.wave-bar {
  width: 4px; background: #2ed573; border-radius: 2px;
  animation: wave 0.6s infinite ease-in-out;
}
.wave-bar:nth-child(2) { animation-delay: 0.1s; }
.wave-bar:nth-child(3) { animation-delay: 0.2s; }
.wave-bar:nth-child(4) { animation-delay: 0.3s; }
.wave-bar:nth-child(5) { animation-delay: 0.15s; }
.wave-bar:nth-child(6) { animation-delay: 0.25s; }
.wave-bar:nth-child(7) { animation-delay: 0.05s; }
@keyframes wave {
  0%,100% { height: 6px; }
  50% { height: 20px; }
}
.waveform.hidden { visibility: hidden; }

/* ── 결과 화면 ── */
#screen-result {
  background: white;
  border-radius: 24px;
  box-shadow: 0 8px 32px rgba(0,0,0,0.1);
  padding: 28px 24px;
  text-align: center;
}
.result-box {
  border-radius: 18px; padding: 20px; margin-bottom: 16px;
  border: 3px solid transparent;
}
.result-box.correct { background: #f0fff4; border-color: #2ed573; }
.result-box.retry   { background: #fff8f0; border-color: #ffa502; }
.result-box.wrong   { background: #fff5f5; border-color: #ff6b81; }
.result-emoji { font-size: 48px; margin-bottom: 8px; }
.result-label { font-size: 20px; font-weight: bold; margin-bottom: 4px; }
.result-label.correct { color: #2ed573; }
.result-label.retry   { color: #ffa502; }
.result-label.wrong   { color: #ff6b81; }
.result-answer { font-size: 14px; color: #888; }
.result-animal { font-size: 28px; font-weight: bold; color: #333; margin-top: 6px; }
.result-image {
  width: 140px; height: 140px; border-radius: 14px; object-fit: cover;
  border: 2px solid #eee; margin: 12px auto; display: block;
}
#btn-next {
  width: 100%; padding: 14px; border-radius: 14px; border: none;
  background: #1e90ff; color: white; font-size: 16px; font-weight: bold;
  cursor: pointer; transition: background 0.15s;
}
#btn-next:hover { background: #1a7fd4; }

/* ── 완료 화면 ── */
#screen-done {
  background: white; border-radius: 24px;
  box-shadow: 0 8px 32px rgba(0,0,0,0.1);
  padding: 32px 24px; text-align: center;
}
#screen-done h2 { font-size: 24px; color: #333; margin: 12px 0 6px; }
.score-display { font-size: 48px; font-weight: bold; color: #ff9500; margin: 16px 0; }
#btn-restart {
  width: 100%; padding: 14px; border-radius: 14px; border: none;
  background: #ff9500; color: white; font-size: 16px; font-weight: bold;
  cursor: pointer;
}
</style>
</head>
<body>

<!-- 설정 화면 -->
<div id="screen-setup" class="screen active">
  <h1>🐾 동물 말하기 퀴즈</h1>
  <p class="subtitle">사진을 보고 동물 이름을 말해보세요!</p>
  <div class="setting-group">
    <label>⏱ 제한 시간</label>
    <div class="chips" id="chips-time">
      <div class="chip" data-val="5">5초</div>
      <div class="chip selected" data-val="10">10초</div>
      <div class="chip" data-val="15">15초</div>
      <div class="chip" data-val="30">30초</div>
    </div>
  </div>
  <div class="setting-group">
    <label>📝 문제 수</label>
    <div class="chips" id="chips-count">
      <div class="chip selected" data-val="10">10개</div>
      <div class="chip" data-val="20">20개</div>
      <div class="chip" data-val="50">50개</div>
    </div>
  </div>
  <button id="btn-start">🚀 게임 시작!</button>
</div>

<!-- 퀴즈 화면 -->
<div id="screen-quiz" class="screen">
  <div class="quiz-header">
    <div class="progress" id="progress-text">1 / 10</div>
    <div class="timer" id="timer-display">⏱ 10초</div>
  </div>
  <img id="animal-img" class="animal-image loading" src="" alt="동물 사진">
  <div class="mic-status" id="mic-status">🎤 자동으로 듣고 있어요!</div>
  <div class="waveform" id="waveform">
    <div class="wave-bar" style="height:8px"></div>
    <div class="wave-bar" style="height:14px"></div>
    <div class="wave-bar" style="height:20px"></div>
    <div class="wave-bar" style="height:12px"></div>
    <div class="wave-bar" style="height:6px"></div>
    <div class="wave-bar" style="height:18px"></div>
    <div class="wave-bar" style="height:10px"></div>
  </div>
</div>

<!-- 결과 화면 -->
<div id="screen-result" class="screen">
  <div class="result-box" id="result-box">
    <div class="result-emoji" id="result-emoji">🎉</div>
    <div class="result-label" id="result-label">정답이에요!</div>
    <div class="result-answer" id="result-answer"></div>
    <div class="result-animal" id="result-animal"></div>
  </div>
  <img id="result-img" class="result-image" src="" alt="">
  <button id="btn-next">다음 문제 →</button>
</div>

<!-- 완료 화면 -->
<div id="screen-done" class="screen">
  <div style="font-size:56px">🏆</div>
  <h2>퀴즈 완료!</h2>
  <div class="score-display" id="score-display">0 / 0</div>
  <p style="color:#888;margin-bottom:20px">잘했어요!</p>
  <button id="btn-restart">🔄 다시 하기</button>
</div>

<script>
let animals = [];
let queue = [];
let settings = { time: 10, count: 10 };
let currentAnimal = null;
let timerInterval = null;
let timerLeft = 0;
let retryUsed = false;
let score = 0;
let totalAnswered = 0;
let mediaStream = null;
let mediaRecorder = null;
let audioChunks = [];
let recordingTimeout = null;

// ── 설정 화면 ──
document.querySelectorAll('#chips-time .chip').forEach(c => {
  c.addEventListener('click', () => {
    document.querySelectorAll('#chips-time .chip').forEach(x => x.classList.remove('selected'));
    c.classList.add('selected');
    settings.time = parseInt(c.dataset.val);
  });
});
document.querySelectorAll('#chips-count .chip').forEach(c => {
  c.addEventListener('click', () => {
    document.querySelectorAll('#chips-count .chip').forEach(x => x.classList.remove('selected'));
    c.classList.add('selected');
    settings.count = parseInt(c.dataset.val);
  });
});

document.getElementById('btn-start').addEventListener('click', startGame);
document.getElementById('btn-next').addEventListener('click', nextQuestion);
document.getElementById('btn-restart').addEventListener('click', () => showScreen('setup'));

async function startGame() {
  if (!animals.length) {
    const res = await fetch('/api/animals');
    animals = await res.json();
  }
  const shuffled = [...animals].sort(() => Math.random() - 0.5);
  queue = shuffled.slice(0, settings.count);
  score = 0;
  totalAnswered = 0;
  showScreen('quiz');
  loadQuestion();
}

async function loadQuestion() {
  if (!queue.length) { showDone(); return; }
  currentAnimal = queue.shift();
  retryUsed = false;
  totalAnswered++;

  const img = document.getElementById('animal-img');
  img.src = '';
  img.classList.add('loading');
  document.getElementById('progress-text').textContent =
    `${totalAnswered} / ${settings.count}`;

  img.src = `/api/image?animal=${encodeURIComponent(currentAnimal.en)}&t=${Date.now()}`;
  img.onload = () => img.classList.remove('loading');
  img.onerror = () => { img.src = ''; img.classList.remove('loading'); };

  startTimer();
  await startRecording();
}

function startTimer() {
  clearInterval(timerInterval);
  timerLeft = settings.time;
  updateTimerDisplay();
  timerInterval = setInterval(() => {
    timerLeft--;
    updateTimerDisplay();
    if (timerLeft <= 0) { clearInterval(timerInterval); }
  }, 1000);
}

function updateTimerDisplay() {
  const el = document.getElementById('timer-display');
  el.textContent = `⏱ ${timerLeft}초`;
  el.classList.toggle('warning', timerLeft <= 3);
}

async function startRecording() {
  try {
    mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (e) {
    setMicStatus('error');
    return;
  }
  audioChunks = [];
  mediaRecorder = new MediaRecorder(mediaStream);
  mediaRecorder.ondataavailable = e => { if (e.data.size > 0) audioChunks.push(e.data); };
  mediaRecorder.onstop = submitAudio;
  mediaRecorder.start();
  setMicStatus('recording');
  // 4초 후 자동 제출
  recordingTimeout = setTimeout(() => {
    if (mediaRecorder && mediaRecorder.state === 'recording') mediaRecorder.stop();
  }, 4000);
}

function setMicStatus(state) {
  const el = document.getElementById('mic-status');
  const wv = document.getElementById('waveform');
  if (state === 'recording') {
    el.className = 'mic-status'; el.textContent = '🎤 자동으로 듣고 있어요!';
    wv.classList.remove('hidden');
  } else if (state === 'thinking') {
    el.className = 'mic-status thinking'; el.textContent = '🤔 생각 중...';
    wv.classList.add('hidden');
  } else if (state === 'done') {
    el.className = 'mic-status done'; el.textContent = '✅ 인식 완료!';
    wv.classList.add('hidden');
  } else {
    el.className = 'mic-status'; el.textContent = '⚠️ 마이크 오류';
    wv.classList.add('hidden');
  }
}

async function submitAudio() {
  stopStream();
  setMicStatus('thinking');
  clearInterval(timerInterval);

  const blob = new Blob(audioChunks, { type: 'audio/webm' });
  const fd = new FormData();
  fd.append('audio', blob, 'audio.webm');

  let text = '';
  try {
    const res = await fetch('/api/transcribe', { method: 'POST', body: fd });
    const data = await res.json();
    text = data.text || '';
  } catch (e) { text = ''; }

  setMicStatus('done');
  judgeAnswer(text);
}

function judgeAnswer(text) {
  const correct = text.includes(currentAnimal.ko);
  if (correct) {
    score++;
    showResult('correct', text);
  } else if (!retryUsed) {
    retryUsed = true;
    showResult('retry', text);
  } else {
    showResult('wrong', text);
  }
}

function showResult(type, recognizedText) {
  const box = document.getElementById('result-box');
  const emoji = document.getElementById('result-emoji');
  const label = document.getElementById('result-label');
  const answer = document.getElementById('result-answer');
  const animalEl = document.getElementById('result-animal');
  const resultImg = document.getElementById('result-img');
  const nextBtn = document.getElementById('btn-next');

  box.className = `result-box ${type}`;
  resultImg.src = document.getElementById('animal-img').src;

  if (type === 'correct') {
    emoji.textContent = '🎉';
    label.className = 'result-label correct'; label.textContent = '정답이에요!';
    answer.textContent = `"${recognizedText || currentAnimal.ko}" ✓`;
    animalEl.textContent = '';
    nextBtn.textContent = '다음 문제 →';
    nextBtn.onclick = nextQuestion;
  } else if (type === 'retry') {
    emoji.textContent = '🔄';
    label.className = 'result-label retry'; label.textContent = '한 번 더!';
    answer.textContent = '다시 말해보세요!';
    animalEl.textContent = '';
    nextBtn.textContent = '🎤 다시 말하기';
    nextBtn.onclick = doRetry;
  } else {
    emoji.textContent = '😅';
    label.className = 'result-label wrong'; label.textContent = '아쉬워요!';
    answer.textContent = '정답은:';
    animalEl.textContent = currentAnimal.ko;
    nextBtn.textContent = '다음 문제 →';
    nextBtn.onclick = nextQuestion;
  }

  showScreen('result');
}

async function doRetry() {
  showScreen('quiz');
  startTimer();
  await startRecording();
}

function nextQuestion() {
  showScreen('quiz');
  loadQuestion();
}

function showDone() {
  document.getElementById('score-display').textContent = `${score} / ${settings.count}`;
  showScreen('done');
}

function stopStream() {
  clearTimeout(recordingTimeout);
  if (mediaStream) { mediaStream.getTracks().forEach(t => t.stop()); mediaStream = null; }
}

function showScreen(name) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(`screen-${name}`).classList.add('active');
}
</script>
</body>
</html>
```

- [ ] **Step 2: 커밋**

```bash
git add animal_quiz/static/index.html
git commit -m "feat(animal-quiz): 프론트엔드 HTML/JS 추가"
```

---

## Task 5: docker-compose 통합 및 실행

**Files:**
- Modify: `docker-compose.yml`

- [ ] **Step 1: docker-compose.yml에 두 서비스 추가**

`docker-compose.yml`의 기존 서비스 목록 뒤에 추가:

```yaml
  # ──────────────────────────────────────────
  # 동물 STT 서버 — faster-whisper (animal-quiz 내부 전용)
  # 외부 포트 없음, Docker 내부 네트워크로만 통신
  # ──────────────────────────────────────────
  animal-stt:
    build: ./animal_stt
    image: animal-stt:latest
    container_name: animal-stt
    expose:
      - "8095"
    restart: unless-stopped

  # ──────────────────────────────────────────
  # 동물 말하기 퀴즈 — 유아용 음성 퀴즈 게임
  # 접속: http://서버IP:8096
  # ──────────────────────────────────────────
  animal-quiz:
    build: ./animal_quiz
    image: animal-quiz:latest
    container_name: animal-quiz
    restart: unless-stopped
    env_file: .env
    environment:
      - STT_URL=http://animal-stt:8095
    ports:
      - "8096:8096"
    depends_on:
      - animal-stt
```

- [ ] **Step 2: 빌드 및 실행**

```bash
cd /home/tak/home_server
docker compose build animal-stt animal-quiz
docker compose up -d animal-stt animal-quiz
```

Expected: 두 컨테이너 모두 `Up` 상태

- [ ] **Step 3: 서비스 상태 확인**

```bash
docker compose ps animal-stt animal-quiz
docker logs animal-stt --tail 20
docker logs animal-quiz --tail 20
```

Expected: 두 컨테이너 모두 `running`, 오류 없음

- [ ] **Step 4: API 엔드포인트 확인**

```bash
# 동물 목록
curl -s http://localhost:8096/api/animals | python3 -m json.tool | head -20

# 이미지 프록시 (사자 사진)
curl -s -o /tmp/test_lion.jpg "http://localhost:8096/api/image?animal=lion"
file /tmp/test_lion.jpg
```

Expected: animals API → JSON 배열, image API → JPEG 파일

- [ ] **Step 5: 커밋**

```bash
git add docker-compose.yml
git commit -m "feat: animal-quiz 및 animal-stt 서비스를 docker-compose에 추가"
```

---

## Task 6: 통합 테스트 및 브라우저 확인

- [ ] **Step 1: 브라우저에서 게임 접속**

`http://서버IP:8096` 접속 → 설정 화면이 보여야 함

- [ ] **Step 2: 게임 플로우 테스트**

1. 타이머 10초, 문제 수 10개 선택 → "게임 시작!" 클릭
2. 동물 사진이 로딩되고 카운트다운 시작되는지 확인
3. 마이크 권한 허용 후 "자동으로 듣고 있어요!" 표시되는지 확인
4. 4초 후 "생각 중..." → 결과 화면 전환 확인
5. 정답/오답/재시도 흐름 확인

- [ ] **Step 3: STT 직접 테스트**

```bash
curl -s -X POST http://localhost:8095/health
# Expected: {"status": "ok"}
```

- [ ] **Step 4: 최종 커밋**

```bash
git add -p  # 변경된 파일 확인 후 스테이징
git commit -m "test(animal-quiz): 통합 테스트 완료"
```
