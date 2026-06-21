# Korea Travel Map — 구현 핸드오프

## 현재 상태

**브랜치:** `claude/dazzling-archimedes-FOhPH`
**완료된 태스크:** Task 1 (GeoJSON 전처리)
**다음 태스크:** Task 2 (프로젝트 구조) → Task 3 (DB) → Task 4 (Immich) → Task 5 (FastAPI) → Task 6 (HTML/CSS) → Task 7 (D3 지도) → Task 8 (Docker 배포)

---

## 프로젝트 개요

대한민국 시/군 단위 SVG 지도를 웹에 띄우고, 방문 지역을 색칠하며 Immich 사진을 볼 수 있는 FastAPI+Docker 서비스.

- **포트:** 8094
- **스택:** FastAPI + SQLite + D3.js v7 (CDN) + Docker
- **Immich:** 포트 2283 (별도 docker-compose로 실행 중)

---

## 완료된 작업

### Task 1: GeoJSON 전처리 ✅
- `korea_travel_map/geojson/korea_sigun.geojson` — 161개 시/군 단위 병합 완료
- `korea_travel_map/geojson/preprocess.py` — 재전처리 필요 시 사용
- `korea_travel_map/geojson/.gitignore` — raw 파일 제외

---

## 남은 구현 태스크

전체 계획: `docs/superpowers/plans/2026-06-20-korea-travel-map.md`

### Task 2: 프로젝트 기본 구조
`korea_travel_map/requirements.txt`:
```
fastapi==0.111.0
uvicorn==0.29.0
httpx==0.27.0
pytest==8.2.0
pytest-asyncio==0.23.7
respx==0.21.1
```

`korea_travel_map/Dockerfile`:
```dockerfile
FROM python:3.11-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
EXPOSE 8000
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
```

디렉토리: `static/`, `tests/`, `tests/__init__.py`

커밋: `feat(korea-travel-map): project scaffold`

### Task 3: SQLite DB 모듈
`korea_travel_map/db.py`:
```python
import sqlite3
from pathlib import Path

DB_PATH = Path("/data/travel.db")

def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with get_conn() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS region_colors (
                region_id  TEXT PRIMARY KEY,
                color      TEXT NOT NULL,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        """)

def get_all_colors() -> dict[str, str]:
    with get_conn() as conn:
        rows = conn.execute("SELECT region_id, color FROM region_colors").fetchall()
    return {row["region_id"]: row["color"] for row in rows}

def set_color(region_id: str, color: str) -> None:
    with get_conn() as conn:
        conn.execute(
            "INSERT OR REPLACE INTO region_colors (region_id, color) VALUES (?, ?)",
            (region_id, color),
        )

def delete_color(region_id: str) -> None:
    with get_conn() as conn:
        conn.execute("DELETE FROM region_colors WHERE region_id = ?", (region_id,))
```

테스트 `korea_travel_map/tests/test_db.py`:
```python
import pytest
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).parent.parent))
import db

@pytest.fixture(autouse=True)
def tmp_db(monkeypatch, tmp_path):
    monkeypatch.setattr(db, "DB_PATH", tmp_path / "test.db")
    db.init_db()

def test_empty_returns_empty_dict():
    assert db.get_all_colors() == {}

def test_set_and_get():
    db.set_color("서울특별시", "#ff0000")
    assert db.get_all_colors()["서울특별시"] == "#ff0000"

def test_replace():
    db.set_color("부산광역시", "#ff0000")
    db.set_color("부산광역시", "#0000ff")
    assert db.get_all_colors()["부산광역시"] == "#0000ff"

def test_delete():
    db.set_color("대구광역시", "#ff0000")
    db.delete_color("대구광역시")
    assert "대구광역시" not in db.get_all_colors()

def test_delete_nonexistent_is_noop():
    db.delete_color("없는지역")
```

커밋: `feat(korea-travel-map): sqlite db module with tests`

### Task 4: Immich 클라이언트
`korea_travel_map/immich.py`:
```python
import httpx

def _keyword(region_name: str) -> str:
    for suffix in ("특별자치시", "광역시", "특별시", "특별자치도", "시", "군", "구"):
        if region_name.endswith(suffix):
            return region_name[: -len(suffix)]
    return region_name

class ImmichClient:
    def __init__(self, base_url: str, api_key: str):
        self.base_url = base_url.rstrip("/")
        self.headers = {"x-api-key": api_key}

    async def search_by_region(self, region_name: str) -> list[dict]:
        keyword = _keyword(region_name)
        results: dict[str, dict] = {}
        async with httpx.AsyncClient(headers=self.headers, timeout=10) as client:
            try:
                resp = await client.post(
                    f"{self.base_url}/api/search/metadata",
                    json={"city": keyword, "size": 100, "page": 1},
                )
                if resp.status_code == 200:
                    for asset in resp.json().get("assets", {}).get("items", []):
                        results[asset["id"]] = {"id": asset["id"], "date": asset.get("localDateTime", "")}
            except Exception:
                pass
            try:
                resp = await client.get(f"{self.base_url}/api/albums")
                if resp.status_code == 200:
                    matching = [a for a in resp.json() if keyword in a.get("albumName", "")]
                    for album in matching:
                        detail = await client.get(f"{self.base_url}/api/albums/{album['id']}")
                        if detail.status_code == 200:
                            for asset in detail.json().get("assets", []):
                                results[asset["id"]] = {"id": asset["id"], "date": asset.get("localDateTime", "")}
            except Exception:
                pass
        return sorted(results.values(), key=lambda x: x["date"], reverse=True)[:100]

    async def get_thumbnail(self, asset_id: str) -> bytes:
        async with httpx.AsyncClient(headers=self.headers, timeout=10) as client:
            resp = await client.get(f"{self.base_url}/api/assets/{asset_id}/thumbnail")
            resp.raise_for_status()
            return resp.content
```

테스트 `korea_travel_map/tests/test_immich.py` — 전체 내용은 계획 문서 Task 4 참조.

커밋: `feat(korea-travel-map): immich client with tests`

### Task 5: FastAPI 앱
`korea_travel_map/main.py`:
```python
import os
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, HTTPException, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
import db
from immich import ImmichClient

GEOJSON_PATH = Path(__file__).parent / "geojson" / "korea_sigun.geojson"
immich_client: ImmichClient

@asynccontextmanager
async def lifespan(app: FastAPI):
    global immich_client
    db.init_db()
    immich_client = ImmichClient(os.environ["IMMICH_URL"], os.environ["IMMICH_API_KEY"])
    yield

app = FastAPI(lifespan=lifespan)

@app.get("/api/geojson")
def get_geojson():
    if not GEOJSON_PATH.exists():
        raise HTTPException(status_code=500, detail="GeoJSON not found")
    return Response(GEOJSON_PATH.read_text(), media_type="application/json")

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
async def get_photos(region_id: str):
    return await immich_client.search_by_region(region_id)

@app.get("/api/thumbnails/{asset_id}")
async def get_thumbnail(asset_id: str):
    try:
        data = await immich_client.get_thumbnail(asset_id)
        return Response(data, media_type="image/jpeg")
    except Exception:
        raise HTTPException(status_code=502, detail="Immich thumbnail fetch failed")

app.mount("/", StaticFiles(directory=str(Path(__file__).parent / "static"), html=True))
```

테스트 `korea_travel_map/tests/test_api.py` — 전체 내용은 계획 문서 Task 5 참조.

커밋: `feat(korea-travel-map): fastapi app with full api`

### Task 6: 프론트엔드 HTML + CSS
`korea_travel_map/static/index.html` 및 `style.css` — 전체 내용은 계획 문서 Task 6 참조.

커밋: `feat(korea-travel-map): frontend html and css`

### Task 7: D3 SVG 지도 + 인터랙션
`korea_travel_map/static/map.js` — 전체 내용은 계획 문서 Task 7 참조.

커밋: `feat(korea-travel-map): d3 svg map with color picker and photo panel`

### Task 8: Docker Compose 업데이트
`docker-compose.yml`에 추가:
```yaml
  korea-travel-map:
    build: ./korea_travel_map
    image: korea-travel-map:latest
    container_name: korea-travel-map
    restart: unless-stopped
    extra_hosts:
      - "host.docker.internal:host-gateway"
    ports:
      - "8094:8000"
    volumes:
      - korea_travel_data:/data
    environment:
      - IMMICH_URL=http://host.docker.internal:2283
      - IMMICH_API_KEY=여기에_API_키_입력
```

volumes에 `korea_travel_data:` 추가.

커밋: `feat: add korea-travel-map service to docker-compose`

---

## 중요 참고사항

- pytest-asyncio 사용 시 `asyncio_mode = "auto"` 설정 필요할 수 있음
  - `korea_travel_map/pytest.ini` 또는 `pyproject.toml`에 추가
- git 커맨드는 `-C /home/tak/home_server` 플래그 사용
- 권한 모드: `bypassPermissions` (다음 세션부터 적용)
- Immich API 키: Immich UI → 프로필 → Account Settings → API Keys에서 생성

---

## 계획 문서 위치

- 설계 스펙: `docs/superpowers/specs/2026-06-20-korea-travel-map-design.md`
- 구현 계획: `docs/superpowers/plans/2026-06-20-korea-travel-map.md`
