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
