import asyncio
import httpx


def _bbox(geometry: dict) -> tuple[float, float, float, float]:
    """geometry의 바운딩 박스 (min_lon, min_lat, max_lon, max_lat) 반환."""
    coords = []
    if geometry["type"] == "Polygon":
        coords = geometry["coordinates"][0]
    elif geometry["type"] == "MultiPolygon":
        for poly in geometry["coordinates"]:
            coords.extend(poly[0])
    lons = [c[0] for c in coords]
    lats = [c[1] for c in coords]
    return min(lons), min(lats), max(lons), max(lats)


def _point_in_polygon(lon: float, lat: float, polygon: list) -> bool:
    inside = False
    coords = polygon[0]
    n = len(coords)
    j = n - 1
    for i in range(n):
        xi, yi = coords[i][0], coords[i][1]
        xj, yj = coords[j][0], coords[j][1]
        if ((yi > lat) != (yj > lat)) and (lon < (xj - xi) * (lat - yi) / (yj - yi) + xi):
            inside = not inside
        j = i
    return inside


def _contains(geometry: dict, lon: float, lat: float) -> bool:
    if geometry["type"] == "Polygon":
        return _point_in_polygon(lon, lat, geometry["coordinates"])
    elif geometry["type"] == "MultiPolygon":
        return any(_point_in_polygon(lon, lat, poly) for poly in geometry["coordinates"])
    return False


def _build_index_sync(markers: list[dict], features: list) -> dict[str, list[str]]:
    """CPU-intensive 인덱스 빌드 — 스레드풀에서 실행."""
    # 지역별 바운딩 박스 + geometry 미리 계산
    regions = []
    for f in features:
        name = f["properties"]["name"]
        geom = f["geometry"]
        bbox = _bbox(geom)
        regions.append((name, geom, bbox))

    index: dict[str, list[str]] = {name: [] for name, _, _ in regions}

    for m in markers:
        lon, lat = m["lon"], m["lat"]
        for name, geom, (min_lon, min_lat, max_lon, max_lat) in regions:
            # 바운딩 박스로 1차 필터
            if not (min_lon <= lon <= max_lon and min_lat <= lat <= max_lat):
                continue
            if _contains(geom, lon, lat):
                index[name].append(m["id"])
                break

    return index


async def build_region_index(client: "ImmichClient", features: list) -> dict[str, list[str]]:
    markers = await client._fetch_markers()
    return await asyncio.to_thread(_build_index_sync, markers, features)


class ImmichClient:
    def __init__(self, base_url: str, api_key: str):
        self.base_url = base_url.rstrip("/")
        self.headers = {"x-api-key": api_key}

    async def _fetch_markers(self) -> list[dict]:
        async with httpx.AsyncClient(headers=self.headers, timeout=60) as client:
            resp = await client.get(f"{self.base_url}/api/map/markers")
            resp.raise_for_status()
            return resp.json()

    async def get_thumbnail(self, asset_id: str) -> bytes:
        async with httpx.AsyncClient(headers=self.headers, timeout=10) as client:
            resp = await client.get(f"{self.base_url}/api/assets/{asset_id}/thumbnail")
            resp.raise_for_status()
            return resp.content
