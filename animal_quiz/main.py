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
            "https://api.unsplash.com/search/photos",
            params={
                "query": f"{animal} animal",
                "per_page": 5,
                "order_by": "relevant",
                "content_filter": "high",
                "orientation": "squarish",
            },
            headers={"Authorization": f"Client-ID {UNSPLASH_KEY}"},
        )
    if resp.status_code != 200:
        raise HTTPException(502, f"Unsplash 오류: {resp.status_code}")
    results = resp.json().get("results", [])
    if not results:
        raise HTTPException(404, f"이미지를 찾을 수 없음: {animal}")
    import random
    img_url = random.choice(results)["urls"]["regular"]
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
