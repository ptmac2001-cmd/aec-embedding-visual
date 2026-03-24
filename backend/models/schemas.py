from typing import List, Optional

from pydantic import BaseModel


class EmbedRequest(BaseModel):
    texts: List[str]


class EmbedResponse(BaseModel):
    embeddings: List[List[float]]
    dimensions: int


class SimilarityRequest(BaseModel):
    text_a: str
    text_b: str


class SimilarityResponse(BaseModel):
    similarity: float


class SearchRequest(BaseModel):
    query: str
    k: int = 10


class SearchResult(BaseModel):
    id: str
    text: str
    description: str
    discipline: str
    source: str
    similarity: float


class SearchResponse(BaseModel):
    results: List[SearchResult]


class VizPoint(BaseModel):
    id: str
    text: str
    x: float
    y: float
    z: Optional[float] = None
    discipline: str
    cluster: int
    source: str


class ClusterInfo(BaseModel):
    cluster_id: int
    label: str
    centroid_x: float
    centroid_y: float
    centroid_z: Optional[float] = None
    size: int
    top_terms: List[str]


class GapRegion(BaseModel):
    x: float
    y: float
    z: Optional[float] = None
    radius: float
    density: float


class VizSearchRequest(BaseModel):
    query: str
    k: int = 10


class VizSearchResponse(BaseModel):
    point: VizPoint
    neighbors: List[VizPoint]
