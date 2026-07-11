"""
Dimension Reduction and Cluster Analysis

After training, this script:
1. Embeds all terms using the fine-tuned model
2. Runs UMAP for 2D and 3D projections
3. Runs HDBSCAN for cluster identification
4. Detects gaps via KDE density estimation
5. Saves everything to data/viz/ for the frontend
"""

import json
import sys
from collections import Counter
from pathlib import Path

import numpy as np
from sentence_transformers import SentenceTransformer

DATA_DIR = Path(__file__).parent.parent.parent / "data"
PROCESSED_DIR = DATA_DIR / "processed"
MODEL_DIR = DATA_DIR / "models"
VIZ_DIR = DATA_DIR / "viz"

MODEL_PATH = str(MODEL_DIR / "aec-bge-small-v1")


def load_terms() -> list[dict]:
    path = PROCESSED_DIR / "terms.jsonl"
    terms = []
    with open(path) as f:
        for line in f:
            terms.append(json.loads(line))
    return terms


def embed_terms(model: SentenceTransformer, terms: list[dict]) -> np.ndarray:
    """Embed all terms using the fine-tuned model."""
    texts = [t["text"] for t in terms]
    print(f"Embedding {len(texts)} terms...")
    embeddings = model.encode(
        texts, normalize_embeddings=True, show_progress_bar=True, batch_size=128
    )
    return embeddings


def run_umap(embeddings: np.ndarray, n_components: int) -> np.ndarray:
    """Run UMAP dimension reduction."""
    from umap import UMAP

    print(f"Running UMAP ({n_components}D)...")
    reducer = UMAP(
        n_components=n_components,
        n_neighbors=15,
        min_dist=0.1,
        metric="cosine",
        random_state=42,
    )
    projection = reducer.fit_transform(embeddings)
    return projection


def run_clustering(projection_3d: np.ndarray) -> np.ndarray:
    """Run HDBSCAN clustering on 3D UMAP projections for visible cluster detection."""
    from hdbscan import HDBSCAN

    print("Running HDBSCAN clustering on UMAP 3D projection...")
    clusterer = HDBSCAN(
        min_cluster_size=40,
        min_samples=5,
        metric="euclidean",
        cluster_selection_method="eom",
    )
    labels = clusterer.fit_predict(projection_3d)
    n_clusters = len(set(labels)) - (1 if -1 in labels else 0)
    noise = (labels == -1).sum()
    print(f"  Found {n_clusters} clusters, {noise} noise points")
    return labels


def detect_gaps(projection_2d: np.ndarray, threshold_percentile: float = 10) -> list[dict]:
    """Detect sparse regions in the 2D projection using KDE."""
    from scipy.stats import gaussian_kde

    print("Detecting gaps via KDE...")
    kde = gaussian_kde(projection_2d.T, bw_method=0.3)

    # Create a grid
    x_min, x_max = projection_2d[:, 0].min() - 1, projection_2d[:, 0].max() + 1
    y_min, y_max = projection_2d[:, 1].min() - 1, projection_2d[:, 1].max() + 1
    xx, yy = np.meshgrid(
        np.linspace(x_min, x_max, 50),
        np.linspace(y_min, y_max, 50),
    )
    grid_points = np.vstack([xx.ravel(), yy.ravel()])
    densities = kde(grid_points)

    # Only consider cells within the data extent (inside the radius containing
    # 95% of points) — otherwise empty corners of the bounding box dominate
    # the low-density percentile and no interior gap ever qualifies.
    center = projection_2d.mean(axis=0)
    max_dist = np.percentile(np.linalg.norm(projection_2d - center, axis=1), 95)
    within = np.linalg.norm(grid_points.T - center, axis=1) < max_dist

    threshold = np.percentile(densities[within], threshold_percentile)
    low_density_mask = within & (densities < threshold)

    gaps = []
    for point, density in zip(grid_points.T[low_density_mask], densities[low_density_mask]):
        gaps.append({
            "x": float(point[0]),
            "y": float(point[1]),
            "z": 0.0,
            "radius": float(0.5 + (1 - density / threshold) * 1.5),
            "density": float(density),
        })

    # Keep the most significant gaps, spaced apart so adjacent low-density
    # grid cells don't stack into overlapping-ring artifacts
    gaps.sort(key=lambda g: g["density"])
    spaced: list[dict] = []
    for g in gaps:
        if all(
            (g["x"] - s["x"]) ** 2 + (g["y"] - s["y"]) ** 2
            > (g["radius"] + s["radius"]) ** 2
            for s in spaced
        ):
            spaced.append(g)
        if len(spaced) >= 12:
            break
    print(f"  Identified {len(spaced)} gap regions")
    return spaced


def generate_cluster_labels(
    terms: list[dict], cluster_labels: np.ndarray, embeddings: np.ndarray
) -> list[dict]:
    """Generate descriptive labels for each cluster."""
    clusters: dict[int, list[int]] = {}
    for i, label in enumerate(cluster_labels):
        if label >= 0:
            clusters.setdefault(label, []).append(i)

    cluster_info = []
    for cluster_id, indices in clusters.items():
        cluster_terms = [terms[i] for i in indices]

        # Most common discipline
        disc_counts = Counter(t.get("discipline", "general") for t in cluster_terms)
        top_discipline = disc_counts.most_common(1)[0][0]

        # Label with the most central term: highest cosine similarity to the
        # cluster's mean embedding (embeddings are normalized)
        cluster_embs = embeddings[indices]
        centroid = cluster_embs.mean(axis=0)
        centroid /= np.linalg.norm(centroid) + 1e-12
        central_order = np.argsort(cluster_embs @ centroid)[::-1]
        top_terms = [cluster_terms[j]["text"] for j in central_order[:5]]

        cluster_info.append({
            "cluster_id": int(cluster_id),
            "label": top_terms[0],
            "size": len(cluster_terms),
            "top_terms": top_terms,
            "discipline": top_discipline,
        })

    return cluster_info


def save_viz_data(
    terms: list[dict],
    projection_2d: np.ndarray,
    projection_3d: np.ndarray,
    cluster_labels: np.ndarray,
    cluster_info: list[dict],
    gaps: list[dict],
):
    """Save all visualization data to JSON files."""
    VIZ_DIR.mkdir(parents=True, exist_ok=True)

    # 2D points
    points_2d = []
    for i, term in enumerate(terms):
        points_2d.append({
            "id": term["id"],
            "text": term["text"],
            "x": float(projection_2d[i, 0]),
            "y": float(projection_2d[i, 1]),
            "discipline": term.get("discipline", "general"),
            "cluster": int(cluster_labels[i]),
            "source": term.get("source", ""),
        })

    # 3D points
    points_3d = []
    for i, term in enumerate(terms):
        points_3d.append({
            "id": term["id"],
            "text": term["text"],
            "x": float(projection_3d[i, 0]),
            "y": float(projection_3d[i, 1]),
            "z": float(projection_3d[i, 2]),
            "discipline": term.get("discipline", "general"),
            "cluster": int(cluster_labels[i]),
            "source": term.get("source", ""),
        })

    # Cluster centroids in 3D
    for info in cluster_info:
        cid = info["cluster_id"]
        mask = cluster_labels == cid
        if mask.any():
            centroid = projection_3d[mask].mean(axis=0)
            info["centroid_x"] = float(centroid[0])
            info["centroid_y"] = float(centroid[1])
            info["centroid_z"] = float(centroid[2])

    # Save
    with open(VIZ_DIR / "umap_2d.json", "w") as f:
        json.dump(points_2d, f)
    with open(VIZ_DIR / "umap_3d.json", "w") as f:
        json.dump(points_3d, f)
    with open(VIZ_DIR / "clusters.json", "w") as f:
        json.dump(cluster_info, f)
    with open(VIZ_DIR / "gaps.json", "w") as f:
        json.dump(gaps, f)

    print(f"\nSaved visualization data to {VIZ_DIR}/")
    print(f"  umap_2d.json: {len(points_2d)} points")
    print(f"  umap_3d.json: {len(points_3d)} points")
    print(f"  clusters.json: {len(cluster_info)} clusters")
    print(f"  gaps.json: {len(gaps)} gap regions")


def reduce():
    """Run the full dimension reduction pipeline."""
    # Check for model
    model_path = Path(MODEL_PATH)
    if not model_path.exists():
        print(f"Fine-tuned model not found at {MODEL_PATH}")
        print("Using base model instead.")
        model_name = "BAAI/bge-small-en-v1.5"
    else:
        model_name = MODEL_PATH

    model = SentenceTransformer(model_name)
    terms = load_terms()

    # Embed
    embeddings = embed_terms(model, terms)

    # UMAP
    projection_2d = run_umap(embeddings, n_components=2)
    projection_3d = run_umap(embeddings, n_components=3)

    # Clustering
    cluster_labels = run_clustering(projection_3d)
    cluster_info = generate_cluster_labels(terms, cluster_labels, embeddings)

    # Gap detection
    gaps = detect_gaps(projection_2d)

    # Save
    save_viz_data(terms, projection_2d, projection_3d, cluster_labels, cluster_info, gaps)

    # Also save embeddings for the API
    np.save(VIZ_DIR / "embeddings.npy", embeddings)
    print(f"  embeddings.npy: {embeddings.shape}")


if __name__ == "__main__":
    reduce()
