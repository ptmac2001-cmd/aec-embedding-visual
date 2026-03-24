"""
Evaluation script for AEC embedding model.

Compares the fine-tuned model against the base model on:
1. Term-definition retrieval (MRR@10, Recall@5)
2. Clustering coherence (ARI against discipline labels)
3. Qualitative spot-checks
"""

import json
import sys
from collections import Counter
from pathlib import Path

import numpy as np
from sentence_transformers import SentenceTransformer
from sklearn.metrics import adjusted_rand_score

DATA_DIR = Path(__file__).parent.parent.parent / "data"
PROCESSED_DIR = DATA_DIR / "processed"
MODEL_DIR = DATA_DIR / "models"

BASE_MODEL = "BAAI/bge-small-en-v1.5"
FINE_TUNED_MODEL = str(MODEL_DIR / "aec-bge-small-v1")

SPOT_CHECK_TERMS = [
    "reinforced concrete",
    "curtain wall",
    "HVAC system",
    "structural steel beam",
    "plumbing fixture",
    "electrical panelboard",
    "stormwater management",
    "clash detection",
    "fire rating",
    "construction schedule",
    "foundation design",
    "building envelope",
    "air handling unit",
    "BIM coordination",
    "seismic design",
    "MEP systems",
    "concrete formwork",
    "roof membrane",
    "elevator shaft",
    "site grading",
]


def load_terms() -> list[dict]:
    path = PROCESSED_DIR / "terms.jsonl"
    terms = []
    with open(path) as f:
        for line in f:
            terms.append(json.loads(line))
    return terms


def retrieval_evaluation(model: SentenceTransformer, terms: list[dict], k: int = 10):
    """Evaluate term-definition retrieval."""
    # Filter terms with descriptions
    with_desc = [t for t in terms if t.get("description") and len(t["description"]) > 20]
    if not with_desc:
        print("No terms with descriptions found.")
        return 0, 0

    queries = [t["text"] for t in with_desc]
    documents = [t["description"] for t in with_desc]

    print(f"  Encoding {len(queries)} queries and {len(documents)} documents...")
    q_embs = model.encode(queries, normalize_embeddings=True, show_progress_bar=True, batch_size=128)
    d_embs = model.encode(documents, normalize_embeddings=True, show_progress_bar=True, batch_size=128)

    # Compute similarity matrix
    sim_matrix = q_embs @ d_embs.T

    # MRR@k and Recall@k
    mrr_sum = 0.0
    recall_count = 0
    for i in range(len(queries)):
        ranked = np.argsort(-sim_matrix[i])[:k]
        if i in ranked:
            rank = np.where(ranked == i)[0][0] + 1
            mrr_sum += 1.0 / rank
            if rank <= 5:
                recall_count += 1

    mrr = mrr_sum / len(queries)
    recall_at_5 = recall_count / len(queries)
    return mrr, recall_at_5


def clustering_evaluation(model: SentenceTransformer, terms: list[dict]):
    """Evaluate clustering coherence against discipline labels."""
    try:
        from hdbscan import HDBSCAN
    except ImportError:
        print("  hdbscan not installed, skipping clustering evaluation")
        return 0.0

    # Filter out 'general' discipline
    labeled_terms = [t for t in terms if t.get("discipline", "general") != "general"]
    if len(labeled_terms) < 50:
        print("  Too few labeled terms for clustering evaluation.")
        return 0.0

    texts = [t["text"] for t in labeled_terms]
    true_labels = [t["discipline"] for t in labeled_terms]

    # Encode
    embeddings = model.encode(texts, normalize_embeddings=True, show_progress_bar=True, batch_size=128)

    # Cluster
    clusterer = HDBSCAN(min_cluster_size=10, metric="euclidean")
    pred_labels = clusterer.fit_predict(embeddings)

    # Filter out noise points (-1)
    mask = pred_labels >= 0
    if mask.sum() < 20:
        print("  Too few clustered points.")
        return 0.0

    ari = adjusted_rand_score(
        [true_labels[i] for i in range(len(true_labels)) if mask[i]],
        pred_labels[mask],
    )
    return ari


def spot_check(model: SentenceTransformer, terms: list[dict]):
    """Show top-5 neighbors for hand-picked terms."""
    all_texts = [t["text"] for t in terms]
    all_embs = model.encode(all_texts, normalize_embeddings=True, show_progress_bar=True, batch_size=128)

    for query in SPOT_CHECK_TERMS:
        q_emb = model.encode([query], normalize_embeddings=True)[0]
        sims = all_embs @ q_emb
        top_idx = np.argsort(-sims)[:6]  # top 6 to skip self-match

        neighbors = []
        for idx in top_idx:
            if all_texts[idx].lower() != query.lower():
                neighbors.append((all_texts[idx], float(sims[idx])))
            if len(neighbors) == 5:
                break

        print(f"\n  '{query}':")
        for text, sim in neighbors:
            print(f"    {sim:.4f}  {text}")


def evaluate():
    """Run full evaluation comparing base and fine-tuned models."""
    terms = load_terms()
    print(f"Loaded {len(terms)} terms\n")

    models_to_eval = [("Base Model", BASE_MODEL)]
    if Path(FINE_TUNED_MODEL).exists():
        models_to_eval.append(("Fine-Tuned Model", FINE_TUNED_MODEL))
    else:
        print(f"Fine-tuned model not found at {FINE_TUNED_MODEL}")
        print("Only evaluating base model.\n")

    for name, model_path in models_to_eval:
        print(f"{'='*60}")
        print(f"Evaluating: {name}")
        print(f"{'='*60}")

        model = SentenceTransformer(model_path)

        # Retrieval
        print("\n1. Retrieval Evaluation:")
        mrr, recall = retrieval_evaluation(model, terms)
        print(f"  MRR@10: {mrr:.4f}")
        print(f"  Recall@5: {recall:.4f}")

        # Clustering
        print("\n2. Clustering Evaluation:")
        ari = clustering_evaluation(model, terms)
        print(f"  Adjusted Rand Index: {ari:.4f}")

        # Spot checks
        print("\n3. Spot Check - Top 5 Neighbors:")
        spot_check(model, terms)

        print()


if __name__ == "__main__":
    evaluate()
