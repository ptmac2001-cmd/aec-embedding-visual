# AEC Embedding Model

A custom sentence embedding model fine-tuned for the Architecture, Engineering, and Construction (AEC) industry, with an interactive 3D visualization explorer.

## Overview

This project fine-tunes [BAAI/bge-small-en-v1.5](https://huggingface.co/BAAI/bge-small-en-v1.5) on AEC-specific terminology and relationships to produce embeddings that understand domain concepts like structural systems, MEP disciplines, construction methods, and BIM workflows.

The model is served via a FastAPI backend and explored through a React-based 3D point cloud visualization that shows how AEC concepts cluster and relate to each other.

## Features

- **Fine-tuned embeddings** for AEC domain similarity matching
- **1,238 AEC terms** from IFC4, MasterFormat, UniFormat, OmniClass, ArXiv papers, and a curated glossary
- **4,038 contrastive training pairs** (term-definition, synonym, hierarchy, cross-ontology, same-discipline)
- **Interactive 3D/2D visualization** with UMAP dimensionality reduction
- **Discipline color-coding** (Structural, Architectural, MEP, Civil, Construction Mgmt, BIM/Digital)
- **Cluster detection** via HDBSCAN and **gap analysis** via KDE
- **Semantic search** — type any AEC term to find its nearest neighbors in the embedding space
- **Click-to-explore** — click any point to see its 10 nearest neighbors with connecting lines

## Project Structure

```
├── backend/
│   ├── main.py                  # FastAPI app with model serving
│   ├── config.py                # Server configuration
│   ├── requirements.txt         # Python dependencies
│   ├── models/
│   │   └── schemas.py           # Pydantic request/response models
│   ├── routers/
│   │   ├── embeddings.py        # /api/embed, /api/similarity, /api/search
│   │   └── visualization.py     # /api/viz/points, clusters, gaps, search
│   ├── training/
│   │   ├── collect_data.py      # Data collection from public AEC ontologies
│   │   ├── build_pairs.py       # Contrastive pair generation
│   │   ├── train.py             # Fine-tuning with MultipleNegativesRankingLoss
│   │   ├── evaluate.py          # MRR@10, Recall@5, clustering ARI evaluation
│   │   └── reduce_dimensions.py # UMAP + HDBSCAN + KDE for visualization
│   └── utils/
│       ├── aec_taxonomy.py      # AEC discipline classifier
│       └── gap_detection.py     # Sparse region detection
├── frontend/
│   ├── src/
│   │   ├── App.tsx              # Main app with sidebar, search, filters
│   │   ├── components/viz/      # 3D/2D scatter plots (React Three Fiber)
│   │   ├── components/search/   # Search bar, neighbor panel
│   │   ├── components/filters/  # Discipline filter checkboxes
│   │   ├── hooks/               # Data fetching and search hooks
│   │   └── api/                 # API client
│   ├── package.json
│   └── vite.config.ts
├── scripts/                     # Training pipeline scripts
├── data/                        # Generated data (gitignored)
├── start.command                # One-click launcher (macOS)
└── .env.example                 # Environment template
```

## Quick Start

### Prerequisites

- Python 3.9+
- Node.js 18+

### Setup

```bash
# Clone the repo
git clone <repo-url>
cd AEC_embedding_model

# Backend
python3 -m venv .venv
source .venv/bin/activate
pip3 install -r backend/requirements.txt

# Frontend
cd frontend
npm install
cd ..

# Environment
cp .env.example .env
```

### Training the Model

```bash
source .venv/bin/activate

# 1. Collect AEC terminology from public sources
python3 -m backend.training.collect_data

# 2. Build contrastive training pairs
python3 -m backend.training.build_pairs

# 3. Fine-tune the model (~4 epochs, ~5 min on Apple Silicon)
python3 -m backend.training.train

# 4. Evaluate the model
python3 -m backend.training.evaluate

# 5. Generate UMAP projections for visualization
python3 -m backend.training.reduce_dimensions
```

### Running

```bash
# Option 1: Use the launcher script (macOS)
./start.command

# Option 2: Start manually
# Terminal 1 - Backend
source .venv/bin/activate
uvicorn backend.main:app --reload --port 8000

# Terminal 2 - Frontend
cd frontend && npm run dev
```

Open http://localhost:5173 to explore the embedding space.

## API Endpoints

| Endpoint | Method | Description |
|---|---|---|
| `/api/embed` | POST | Generate embeddings for input texts |
| `/api/similarity` | POST | Compute cosine similarity between text pairs |
| `/api/search` | POST | Find nearest neighbors for a query |
| `/api/viz/points` | GET | Get UMAP-projected points (2D or 3D) |
| `/api/viz/clusters` | GET | Get HDBSCAN cluster info |
| `/api/viz/gaps` | GET | Get KDE-detected sparse regions |
| `/api/viz/search` | POST | Search and project query into viz space |
| `/health` | GET | Health check |

## Tech Stack

- **Model**: BAAI/bge-small-en-v1.5, fine-tuned with sentence-transformers
- **Backend**: FastAPI, uvicorn, UMAP, HDBSCAN, scikit-learn
- **Frontend**: React 19, TypeScript, Vite, React Three Fiber, drei, Tailwind CSS
- **Training**: MultipleNegativesRankingLoss, 4 epochs, batch size 64, lr 2e-5

## Training Results

Sample similarity scores after fine-tuning:

| Term A | Term B | Similarity |
|---|---|---|
| reinforced concrete beam | steel reinforcement in concrete | 0.777 |
| HVAC ductwork | air handling unit | 0.639 |
| curtain wall system | exterior glazing facade | 0.598 |
| structural steel column | plumbing fixture | 0.422 |

## License

MIT
