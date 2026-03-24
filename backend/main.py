import json
from contextlib import asynccontextmanager
from pathlib import Path

import numpy as np
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from config import Settings

settings = Settings()


PROJECT_ROOT = Path(__file__).parent.parent


def load_model_and_data():
    """Attempt to load the fine-tuned model and precomputed viz data."""
    model = None
    viz_data = None

    model_path = PROJECT_ROOT / settings.model_path
    viz_path = PROJECT_ROOT / settings.viz_cache_path

    print(f"Looking for model at: {model_path}")
    print(f"Looking for viz data at: {viz_path}")

    # Load model
    if model_path.exists():
        try:
            from sentence_transformers import SentenceTransformer
            model = SentenceTransformer(str(model_path), device=settings.device)
            print(f"Loaded model from {model_path}")
        except Exception as e:
            print(f"Warning: Could not load model: {e}")

    # Load viz data (terms, embeddings)
    terms_path = PROJECT_ROOT / "data" / "processed" / "terms.jsonl"
    embeddings_path = viz_path / "embeddings.npy"

    if terms_path.exists() and embeddings_path.exists():
        try:
            terms = []
            with open(terms_path) as f:
                for line in f:
                    terms.append(json.loads(line))
            embeddings = np.load(str(embeddings_path))
            viz_data = {"terms": terms, "embeddings": embeddings}
            print(f"Loaded {len(terms)} terms and embeddings")
        except Exception as e:
            print(f"Warning: Could not load viz data: {e}")

    return model, viz_data


@asynccontextmanager
async def lifespan(app: FastAPI):
    model, viz_data = load_model_and_data()
    app.state.model = model
    app.state.viz_data = viz_data
    yield


app = FastAPI(
    title="AEC Embedding Model API",
    description="Domain-specific embeddings for Architecture, Engineering, and Construction",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
async def health():
    return {
        "status": "ok",
        "model_loaded": app.state.model is not None,
        "viz_data_loaded": app.state.viz_data is not None,
    }


# Import routers after app creation to avoid circular imports
from routers import embeddings, visualization  # noqa: E402

app.include_router(embeddings.router)
app.include_router(visualization.router)
