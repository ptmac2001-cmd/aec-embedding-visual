"""
Export visualization data + quantized embeddings as static frontend assets.

Copies data/viz/*.json into frontend/public/data/ and converts embeddings.npy
into an int8-quantized binary so the browser can run cosine-similarity search
without any backend:

  embeddings.bin   int8[count * dim]   per-vector max-abs quantized
  scales.bin       float32[count]      dequantization scale per vector
  meta.json        {count, dim}        row i corresponds to umap_3d.json[i]

Run after reduce_dimensions.py.
"""

import json
import shutil
from pathlib import Path

import numpy as np

PROJECT_ROOT = Path(__file__).parent.parent.parent
VIZ_DIR = PROJECT_ROOT / "data" / "viz"
OUT_DIR = PROJECT_ROOT / "frontend" / "public" / "data"


def export():
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    for name in ["umap_2d.json", "umap_3d.json", "clusters.json", "gaps.json"]:
        src = VIZ_DIR / name
        if not src.exists():
            raise FileNotFoundError(f"{src} missing — run reduce_dimensions.py first")
        shutil.copy(src, OUT_DIR / name)
        print(f"  copied {name} ({src.stat().st_size / 1024:.0f} KB)")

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

    (OUT_DIR / "embeddings.bin").write_bytes(quantized.tobytes())
    (OUT_DIR / "scales.bin").write_bytes(scales.astype(np.float32).tobytes())
    (OUT_DIR / "meta.json").write_text(json.dumps({"count": int(count), "dim": int(dim)}))

    total = sum(f.stat().st_size for f in OUT_DIR.iterdir())
    print(f"  embeddings.bin: {count} x {dim} int8 ({count * dim / 1024 / 1024:.1f} MB)")
    print(f"\nExported static data to {OUT_DIR} ({total / 1024 / 1024:.1f} MB total)")


if __name__ == "__main__":
    export()
