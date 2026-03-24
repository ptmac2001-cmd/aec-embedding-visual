from fastapi import APIRouter, HTTPException, Request

from models.schemas import (
    EmbedRequest,
    EmbedResponse,
    SearchRequest,
    SearchResponse,
    SimilarityRequest,
    SimilarityResponse,
)

router = APIRouter(prefix="/api", tags=["embeddings"])


def _get_model(request: Request):
    model = request.app.state.model
    if model is None:
        raise HTTPException(status_code=503, detail="Model not loaded. Train the model first.")
    return model


@router.post("/embed", response_model=EmbedResponse)
async def embed(request: Request, body: EmbedRequest):
    model = _get_model(request)
    embeddings = model.encode(body.texts, normalize_embeddings=True)
    return EmbedResponse(
        embeddings=embeddings.tolist(),
        dimensions=embeddings.shape[1],
    )


@router.post("/similarity", response_model=SimilarityResponse)
async def similarity(request: Request, body: SimilarityRequest):
    model = _get_model(request)
    embeddings = model.encode([body.text_a, body.text_b], normalize_embeddings=True)
    sim = float(embeddings[0] @ embeddings[1])
    return SimilarityResponse(similarity=sim)


@router.post("/search", response_model=SearchResponse)
async def search(request: Request, body: SearchRequest):
    model = _get_model(request)
    viz_data = request.app.state.viz_data
    if viz_data is None:
        raise HTTPException(status_code=503, detail="Visualization data not loaded.")

    query_embedding = model.encode([body.query], normalize_embeddings=True)[0]
    terms = viz_data["terms"]
    term_embeddings = viz_data["embeddings"]

    # Compute similarities
    similarities = term_embeddings @ query_embedding
    top_indices = similarities.argsort()[::-1][: body.k]

    results = []
    for idx in top_indices:
        term = terms[idx]
        results.append(
            {
                "id": term["id"],
                "text": term["text"],
                "description": term.get("description", ""),
                "discipline": term.get("discipline", "general"),
                "source": term.get("source", ""),
                "similarity": float(similarities[idx]),
            }
        )
    return SearchResponse(results=results)
