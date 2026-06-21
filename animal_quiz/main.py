import os
import random
import httpx
from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import Response
from animals import ANIMALS

app = FastAPI()

UNSPLASH_KEY = os.environ["UNSPLASH_ACCESS_KEY"]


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
    img_url = random.choice(results)["urls"]["regular"]
    async with httpx.AsyncClient(timeout=15) as client:
        img_resp = await client.get(img_url)
    return Response(
        content=img_resp.content,
        media_type=img_resp.headers.get("content-type", "image/jpeg"),
    )


app.mount("/", StaticFiles(directory="static", html=True), name="static")
