#!/usr/bin/env python3
"""Build a lightweight municipality index from official IBGE APIs.

Sources:
- https://servicodados.ibge.gov.br/api/docs/localidades
- https://servicodados.ibge.gov.br/api/docs/malhas?versao=4
- https://servicodados.ibge.gov.br/api/v1/localidades/municipios
- https://servicodados.ibge.gov.br/api/v4/malhas/paises/BR?intrarregiao=municipio&formato=application/vnd.geo+json&qualidade=minima

The computed point is an approximate municipality center for discovery ranking, not a
residential location or a substitute for address-level distance. Output is committed as
source data; this script is not run at application startup.
"""
from __future__ import annotations

import json
import sys
import urllib.request
from pathlib import Path
from typing import Any

LOCALITIES_URL = "https://servicodados.ibge.gov.br/api/v1/localidades/municipios"
MESH_URL = (
    "https://servicodados.ibge.gov.br/api/v4/malhas/paises/BR"
    "?intrarregiao=municipio&formato=application/vnd.geo+json&qualidade=minima"
)
OUTPUT = Path(__file__).resolve().parents[1] / "server/data/ibge-municipalities.json"


def fetch_json(url: str) -> Any:
    request = urllib.request.Request(url, headers={"User-Agent": "CENA/1.0 municipality-index"})
    with urllib.request.urlopen(request, timeout=90) as response:
        return json.load(response)


def ring_centroid(ring: list[list[float]]) -> tuple[float, float, float]:
    cross_sum = 0.0
    x_sum = 0.0
    y_sum = 0.0
    for current, following in zip(ring, ring[1:]):
        x1, y1 = current[0], current[1]
        x2, y2 = following[0], following[1]
        cross = x1 * y2 - x2 * y1
        cross_sum += cross
        x_sum += (x1 + x2) * cross
        y_sum += (y1 + y2) * cross
    if abs(cross_sum) < 1e-15:
        points = ring[:-1] if len(ring) > 1 and ring[0] == ring[-1] else ring
        if not points:
            return 0.0, 0.0, 0.0
        return len(points), sum(p[0] for p in points) / len(points), sum(p[1] for p in points) / len(points)
    area = cross_sum / 2.0
    return abs(area), x_sum / (3.0 * cross_sum), y_sum / (3.0 * cross_sum)


def polygon_center(geometry: dict[str, Any]) -> tuple[float, float]:
    polygons = geometry["coordinates"] if geometry["type"] == "MultiPolygon" else [geometry["coordinates"]]
    weight_sum = 0.0
    lon_sum = 0.0
    lat_sum = 0.0
    for polygon in polygons:
        for index, ring in enumerate(polygon):
            area, lon, lat = ring_centroid(ring)
            weight = area if index == 0 else -area
            weight_sum += weight
            lon_sum += lon * weight
            lat_sum += lat * weight
    if weight_sum <= 0:
        raise ValueError("Geometry has no positive polygon area")
    return lon_sum / weight_sum, lat_sum / weight_sum


def main() -> None:
    localities = fetch_json(LOCALITIES_URL)
    mesh = fetch_json(MESH_URL)
    metadata: dict[str, dict[str, Any]] = {}
    for municipality in localities:
        code = str(municipality["id"])
        micro = municipality.get("microrregiao") or {}
        meso = micro.get("mesorregiao") or {}
        uf = meso.get("UF") or intermediate.get("UF") or {}
        region = uf.get("regiao") or {}
        immediate = municipality.get("regiao-imediata") or {}
        intermediate = immediate.get("regiao-intermediaria") or {}
        metadata[code] = {
            "code": code,
            "name": municipality["nome"],
            "uf": uf.get("sigla", ""),
            "state": uf.get("nome", ""),
            "regionCode": str(region.get("id", "")),
            "region": region.get("nome", ""),
            "immediateRegionCode": str(immediate.get("id", "")),
            "immediateRegion": immediate.get("nome", ""),
            "intermediateRegionCode": str(intermediate.get("id", "")),
            "intermediateRegion": intermediate.get("nome", ""),
        }

    found = 0
    for feature in mesh.get("features", []):
        code = str(feature.get("properties", {}).get("codarea", ""))
        item = metadata.get(code)
        if not item:
            continue
        lon, lat = polygon_center(feature["geometry"])
        item["longitude"] = round(lon, 6)
        item["latitude"] = round(lat, 6)
        found += 1

    rows = sorted((row for row in metadata.values() if "latitude" in row), key=lambda row: (row["uf"], row["name"], row["code"]))
    if found != len(metadata) or len(rows) != len(metadata):
        missing = [code for code, row in metadata.items() if "latitude" not in row]
        raise RuntimeError(f"IBGE data mismatch: {found} geometries / {len(metadata)} localities; missing examples: {missing[:10]}")
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(rows, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Wrote {len(rows)} municipalities to {OUTPUT}")


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(f"Failed to build IBGE municipality index: {error}", file=sys.stderr)
        raise
