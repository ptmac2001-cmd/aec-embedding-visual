import json
from pathlib import Path
from typing import List, Union

from fastapi import APIRouter, HTTPException, Query, Request

from config import settings
from models.schemas import (
    ClusterInfo,
    GapRegion,
    VizPoint,
    VizSearchRequest,
    VizSearchResponse,
)

PROJECT_ROOT = Path(__file__).parent.parent.parent
router = APIRouter(prefix="/api/viz", tags=["visualization"])


def _load_json(filename: str) -> Union[list, dict]:
    path = PROJECT_ROOT / settings.viz_cache_path / filename
    if not path.exists():
        raise HTTPException(status_code=404, detail=f"Viz data not found: {filename}")
    with open(path) as f:
        return json.load(f)


@router.get("/points", response_model=List[VizPoint])
async def get_points(dim: int = Query(3, ge=2, le=3)):
    filename = f"umap_{dim}d.json"
    return _load_json(filename)


@router.get("/clusters", response_model=List[ClusterInfo])
async def get_clusters():
    return _load_json("clusters.json")


@router.get("/gaps", response_model=List[GapRegion])
async def get_gaps():
    return _load_json("gaps.json")


@router.get("/neighbors/{term_id}")
async def get_neighbors(request: Request, term_id: str, k: int = Query(10, ge=1, le=50)):
    viz_data = request.app.state.viz_data
    if viz_data is None:
        raise HTTPException(status_code=503, detail="Visualization data not loaded.")

    terms = viz_data["terms"]
    embeddings = viz_data["embeddings"]

    # Find the term
    term_idx = None
    for i, t in enumerate(terms):
        if t["id"] == term_id:
            term_idx = i
            break
    if term_idx is None:
        raise HTTPException(status_code=404, detail=f"Term not found: {term_id}")

    # Find nearest neighbors
    query_emb = embeddings[term_idx]
    similarities = embeddings @ query_emb
    top_indices = similarities.argsort()[::-1][1 : k + 1]  # exclude self

    neighbors = []
    for idx in top_indices:
        term = terms[idx]
        neighbors.append(
            {
                "id": term["id"],
                "text": term["text"],
                "similarity": float(similarities[idx]),
                "discipline": term.get("discipline", "general"),
            }
        )
    return neighbors


@router.post("/search", response_model=VizSearchResponse)
async def viz_search(request: Request, body: VizSearchRequest):
    model = request.app.state.model
    viz_data = request.app.state.viz_data
    if model is None or viz_data is None:
        raise HTTPException(status_code=503, detail="Model or viz data not loaded.")

    import numpy as np
    from umap import UMAP

    # Embed the query
    query_emb = model.encode([body.query], normalize_embeddings=True)[0]

    # Project using the saved UMAP transformer
    umap_model = viz_data.get("umap_3d_model")
    if umap_model is not None:
        projected = umap_model.transform(query_emb.reshape(1, -1))[0]
        x, y, z = float(projected[0]), float(projected[1]), float(projected[2])
    else:
        x, y, z = 0.0, 0.0, 0.0

    # Find neighbors
    terms = viz_data["terms"]
    embeddings = viz_data["embeddings"]
    similarities = embeddings @ query_emb
    top_indices = similarities.argsort()[::-1][: body.k]

    # Load 3D points for neighbor positions
    points_3d = _load_json("umap_3d.json")
    points_by_id = {p["id"]: p for p in points_3d}

    query_point = VizPoint(
        id="__query__",
        text=body.query,
        x=x,
        y=y,
        z=z,
        discipline="query",
        cluster=-1,
        source="user_query",
    )

    neighbors = []
    for idx in top_indices:
        term = terms[idx]
        p = points_by_id.get(term["id"])
        if p:
            neighbors.append(VizPoint(**p))

    return VizSearchResponse(point=query_point, neighbors=neighbors)
