"""
Export visualization data + quantized embeddings as static frontend assets.

Copies data/viz/*.json into frontend/public/data/ and converts embeddings.npy
into an int8-quantized binary so the browser can run cosine-similarity search
without any backend:

  embeddings.bin   int8[count * dim]   per-vector max-abs quantized
  scales.bin       float32[count]      dequantization scale per vector
  edges.bin        uint32[n_edges * 2] ontology parent-child pairs (row indices)
  meta.json        {count, dim, edges} row i corresponds to umap_3d.json[i]

Run after reduce_dimensions.py.
"""

import json
import shutil
from pathlib import Path

import numpy as np

PROJECT_ROOT = Path(__file__).parent.parent.parent
VIZ_DIR = PROJECT_ROOT / "data" / "viz"
PROCESSED_DIR = PROJECT_ROOT / "data" / "processed"
OUT_DIR = PROJECT_ROOT / "frontend" / "public" / "data"


def build_hierarchy_edges() -> np.ndarray:
    """Ontology parent-child edges as (child_row, parent_row) index pairs.

    Term order in terms.jsonl matches the embedding matrix and umap_3d.json.
    The `parent` field stores the parent's display text; terms were deduped
    case-insensitively on text, so the same key resolves rows here.
    """
    terms = [json.loads(line) for line in open(PROCESSED_DIR / "terms.jsonl")]
    row_by_text = {}
    for i, t in enumerate(terms):
        row_by_text.setdefault(t["text"].lower().strip(), i)

    edges = []
    for i, t in enumerate(terms):
        parent = t.get("parent")
        if not parent:
            continue
        parent_row = row_by_text.get(parent.lower().strip())
        if parent_row is not None and parent_row != i:
            edges.append((i, parent_row))
    return np.array(edges, dtype=np.uint32)


def apply_curated_cluster_names():
    """Overlay hand-curated category names onto the machine-picked labels."""
    overlay_path = Path(__file__).parent / "cluster_names.json"
    clusters = json.loads((VIZ_DIR / "clusters.json").read_text())
    if overlay_path.exists():
        overlay = json.loads(overlay_path.read_text())
        renamed = 0
        for c in clusters:
            name = overlay.get(str(c["cluster_id"]))
            if name:
                c["label"] = name
                renamed += 1
        print(f"  applied {renamed}/{len(clusters)} curated cluster names")
    (OUT_DIR / "clusters.json").write_text(json.dumps(clusters))


def export():
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    for name in ["umap_2d.json", "umap_3d.json", "gaps.json"]:
        src = VIZ_DIR / name
        if not src.exists():
            raise FileNotFoundError(f"{src} missing — run reduce_dimensions.py first")
        shutil.copy(src, OUT_DIR / name)
        print(f"  copied {name} ({src.stat().st_size / 1024:.0f} KB)")

    apply_curated_cluster_names()

    embeddings = np.load(VIZ_DIR / "embeddings.npy").astype(np.float32)
    count, dim = embeddings.shape

    # Per-vector max-abs int8 quantization. Embeddings are L2-normalized, so
    # dot(q_a, q_b) * scale_a * scale_b approximates cosine similarity.
    scales = np.abs(embeddings).max(axis=1) / 127.0
    scales[scales == 0] = 1.0
    quantized = np.clip(np.round(embeddings / scales[:, None]), -127, 127).astype(np.int8)

    # Verify quantization quality on a few random pairs
    rng = np.random.default_rng(42)
    idx = rng.integers(0, count, size=(200, 2))
    exact = np.sum(embeddings[idx[:, 0]] * embeddings[idx[:, 1]], axis=1)
    approx = np.sum(
        quantized[idx[:, 0]].astype(np.float32) * quantized[idx[:, 1]].astype(np.float32),
        axis=1,
    ) * scales[idx[:, 0]] * scales[idx[:, 1]]
    max_err = np.abs(exact - approx).max()
    print(f"  quantization max error on sampled cosine sims: {max_err:.4f}")

    edges = build_hierarchy_edges()
    (OUT_DIR / "edges.bin").write_bytes(edges.tobytes())
    print(f"  edges.bin: {len(edges)} hierarchy edges")

    (OUT_DIR / "embeddings.bin").write_bytes(quantized.tobytes())
    (OUT_DIR / "scales.bin").write_bytes(scales.astype(np.float32).tobytes())
    (OUT_DIR / "meta.json").write_text(
        json.dumps({"count": int(count), "dim": int(dim), "edges": int(len(edges))})
    )

    total = sum(f.stat().st_size for f in OUT_DIR.iterdir())
    print(f"  embeddings.bin: {count} x {dim} int8 ({count * dim / 1024 / 1024:.1f} MB)")
    print(f"\nExported static data to {OUT_DIR} ({total / 1024 / 1024:.1f} MB total)")


if __name__ == "__main__":
    export()
