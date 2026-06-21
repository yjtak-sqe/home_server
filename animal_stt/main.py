# animal_stt/main.py
import tempfile
import os
from fastapi import FastAPI, UploadFile, File, HTTPException
from faster_whisper import WhisperModel

app = FastAPI()
model = WhisperModel("small", device="cpu", compute_type="int8")

@app.post("/transcribe")
async def transcribe(audio: UploadFile = File(...)):
    data = await audio.read()
    if not data:
        raise HTTPException(400, "빈 오디오 파일")
    suffix = ".webm" if audio.content_type and "webm" in audio.content_type else ".wav"
    tmp_path = None
    try:
        with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as f:
            f.write(data)
            tmp_path = f.name
        segments, _ = model.transcribe(
            tmp_path,
            language="ko",
            beam_size=5,
            vad_filter=True,
            condition_on_previous_text=False,
        )
        text = "".join(s.text for s in segments).strip()
    finally:
        if tmp_path:
            os.unlink(tmp_path)
    return {"text": text}

@app.get("/health")
def health():
    return {"status": "ok"}
