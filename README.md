# AEC Embedding Explorer

A custom sentence embedding model fine-tuned for the Architecture, Engineering, and Construction (AEC) industry, explored through an interactive 3D point cloud — **running entirely in your browser**. No backend, no server: the fine-tuned model itself runs client-side via WebAssembly.

## Overview

This project fine-tunes [BAAI/bge-small-en-v1.5](https://huggingface.co/BAAI/bge-small-en-v1.5) on ~16,800 AEC terms from industry-standard ontologies so the embeddings understand domain concepts like structural systems, MEP disciplines, construction products, and BIM workflows.

The result is deployed as a fully static site:

- **Point cloud** — 16,803 AEC terms projected to 3D with UMAP, color-coded by discipline
- **In-browser semantic search** — the fine-tuned model (quantized ONNX, ~30 MB) runs locally via [transformers.js](https://huggingface.co/docs/transformers.js); type any phrase and watch it land in the embedding space
- **Click-to-explore** — clicking a point computes its true nearest neighbors by cosine similarity against an int8-quantized embedding matrix, in milliseconds, in JavaScript
- **141 labeled clusters** (HDBSCAN) and sparse-region detection (KDE)

## Data Sources (all public)

| Source | Terms | What it contributes |
|---|---|---|
| [Uniclass 2015](https://uniclass.thenbs.com/) (NBS, via bSDD) | 14,277 | Products, systems, spaces, activities, roles — with full hierarchy |
| [IFC 4.3](https://ifc43-docs.standards.buildingsmart.org/) (buildingSMART, via bSDD) | 2,162 | Schema classes with official definitions |
| Curated AEC glossary | 117 | Hand-written definitions across all disciplines |
| MasterFormat / UniFormat / OmniClass divisions | 192 | Cross-ontology classification anchors |
| IFC property sets | 55 | Common element properties |

Ontology data is fetched from the free [buildingSMART Data Dictionary API](https://api.bsdd.buildingsmart.org/). Uniclass 2015 is © NBS, licensed CC BY-ND 4.0.

## Training

21,624 contrastive pairs trained with `MultipleNegativesRankingLoss` (4 epochs, batch 64, lr 2e-5, ~8 min on Apple Silicon):

- **15,678 parent–child hierarchy pairs** from the Uniclass and IFC ontologies
- 2,490 term–definition pairs
- 3,000 same-discipline pairs
- Synonym/abbreviation pairs (HVAC, BIM, RFI, …) and cross-ontology alignments

Sample similarities after fine-tuning — related pairs score high while unrelated cross-discipline pairs are pushed apart:

| Term A | Term B | Similarity |
|---|---|---|
| reinforced concrete beam | steel reinforcement in concrete | 0.69 |
| HVAC ductwork | air handling unit | 0.44 |
| curtain wall system | exterior glazing facade | 0.40 |
| structural steel column | plumbing fixture | **0.20** |
| foundation footing | rooftop solar panel | **0.18** |

## Project Structure

```
├── backend/
│   ├── training/
│   │   ├── bsdd.py              # buildingSMART Data Dictionary API client
│   │   ├── collect_data.py      # Pull Uniclass + IFC + curated glossaries
│   │   ├── build_pairs.py       # Contrastive pair generation
│   │   ├── train.py             # Fine-tuning with MultipleNegativesRankingLoss
│   │   ├── evaluate.py          # MRR@10, Recall@5, clustering ARI
│   │   ├── reduce_dimensions.py # UMAP + HDBSCAN + KDE gap detection
│   │   ├── export_static.py     # Viz JSON + int8 embedding matrix → frontend
│   │   └── export_onnx.py       # Fine-tuned model → quantized ONNX → frontend
│   ├── main.py                  # (Optional) FastAPI server for API access
│   └── ...
├── frontend/
│   ├── public/
│   │   ├── data/                # Pre-computed viz data + embeddings (committed)
│   │   └── models/              # Quantized ONNX model (committed)
│   └── src/
│       ├── lib/staticData.ts    # In-browser cosine similarity over int8 matrix
│       ├── lib/embedder.ts      # transformers.js model loading
│       ├── components/viz/      # 3D/2D scatter plots (React Three Fiber)
│       └── ...
└── .github/workflows/deploy.yml # GitHub Pages deployment
```

## Quick Start (frontend only)

The repo ships with pre-computed data and the exported model, so you only need Node:

```bash
cd frontend
npm install
npm run dev     # open http://localhost:5173
```

## Retraining from Scratch

```bash
python3 -m venv .venv && source .venv/bin/activate
pip3 install -r backend/requirements.txt
cd backend

python3 -m training.collect_data        # fetch ontologies from bSDD (cached)
python3 -m training.build_pairs         # generate contrastive pairs
python3 -m training.train               # fine-tune (~8 min on Apple Silicon)
python3 -m training.reduce_dimensions   # UMAP + HDBSCAN + gaps
python3 -m training.export_static       # → frontend/public/data/
python3 -m training.export_onnx         # → frontend/public/models/  (needs optimum[onnxruntime])
```

## Tech Stack

- **Model**: BAAI/bge-small-en-v1.5 fine-tuned with sentence-transformers, quantized to int8 ONNX
- **In-browser inference**: transformers.js (WASM), int8 embedding matrix + cosine similarity in plain JS
- **Frontend**: React 19, TypeScript, Vite, React Three Fiber, drei, Tailwind CSS
- **Pipeline**: UMAP, HDBSCAN, scipy KDE

## License

MIT. Uniclass 2015 data © NBS (CC BY-ND 4.0); IFC © buildingSMART International.
