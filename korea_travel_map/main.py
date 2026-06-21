import asyncio
import json
import logging
import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

import db
from immich import ImmichClient, build_region_index

logger = logging.getLogger("korea_travel_map")

GEOJSON_PATH = Path(__file__).parent / "geojson" / "korea_sigun.geojson"
immich_client: ImmichClient
region_photo_index: dict[str, list[str]] = {}  # region_name -> [asset_id, ...]

REGION_LIMITS: dict[str, int] = {
    "대구광역시": 1000,
}


async def _build_index_background(features: list):
    global region_photo_index
    logger.info("공간 인덱스 빌드 시작 (백그라운드)...")
    region_photo_index = await build_region_index(immich_client, features)
    logger.info(f"공간 인덱스 완료: {sum(len(v) for v in region_photo_index.values())}장 분류됨")


@asynccontextmanager
async def lifespan(app: FastAPI):
    global immich_client
    db.init_db()
    immich_client = ImmichClient(
        os.environ["IMMICH_URL"],
        os.environ["IMMICH_API_KEY"],
    )
    if GEOJSON_PATH.exists():
        features = json.loads(GEOJSON_PATH.read_text())["features"]
        asyncio.create_task(_build_index_background(features))
    yield


app = FastAPI(lifespan=lifespan)


@app.get("/api/geojson")
def get_geojson():
    if not GEOJSON_PATH.exists():
        raise HTTPException(status_code=500, detail="GeoJSON not found")
    return Response(
        GEOJSON_PATH.read_text(),
        media_type="application/json",
        headers={"Cache-Control": "public, max-age=86400"},
    )


@app.get("/api/regions")
def get_regions():
    return db.get_all_colors()


class ColorPayload(BaseModel):
    color: str


@app.put("/api/regions/{region_id}")
def set_region(region_id: str, payload: ColorPayload):
    db.set_color(region_id, payload.color)
    return {"ok": True}


@app.delete("/api/regions/{region_id}")
def delete_region(region_id: str):
    db.delete_color(region_id)
    return {"ok": True}


@app.get("/api/photos/{region_id}")
def get_photos(region_id: str):
    if not region_photo_index:
        raise HTTPException(status_code=503, detail="인덱스 준비 중입니다. 잠시 후 다시 시도하세요.")
    ids = region_photo_index.get(region_id)
    if ids is None:
        raise HTTPException(status_code=404, detail="Region not found")
    limit = REGION_LIMITS.get(region_id)
    result = ids[:limit] if limit else ids
    return [{"id": i} for i in result]


@app.get("/api/thumbnails/{asset_id}")
async def get_thumbnail(asset_id: str):
    try:
        data = await immich_client.get_thumbnail(asset_id)
        return Response(data, media_type="image/jpeg")
    except Exception:
        raise HTTPException(status_code=502, detail="Immich thumbnail fetch failed")


app.mount("/", StaticFiles(directory=str(Path(__file__).parent / "static"), html=True))
