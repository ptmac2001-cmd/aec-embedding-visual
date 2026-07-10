"""
Export the fine-tuned sentence-transformers model to quantized ONNX for
in-browser inference with transformers.js.

Output layout (what transformers.js expects for a local model):

  frontend/public/models/aec-bge-small/
    config.json
    tokenizer.json
    tokenizer_config.json
    special_tokens_map.json
    onnx/model_quantized.onnx   (~34 MB int8)

Requires: pip install "optimum[onnxruntime]"
"""

import shutil
from pathlib import Path

PROJECT_ROOT = Path(__file__).parent.parent.parent
MODEL_PATH = PROJECT_ROOT / "data" / "models" / "aec-bge-small-v1"
OUT_DIR = PROJECT_ROOT / "frontend" / "public" / "models" / "aec-bge-small"


def export():
    from optimum.onnxruntime import ORTModelForFeatureExtraction
    from onnxruntime.quantization import QuantType, quantize_dynamic
    from transformers import AutoTokenizer

    if not MODEL_PATH.exists():
        raise FileNotFoundError(f"Fine-tuned model not found at {MODEL_PATH} — run train.py first")

    onnx_dir = OUT_DIR / "onnx"
    onnx_dir.mkdir(parents=True, exist_ok=True)

    print(f"Exporting {MODEL_PATH} to ONNX...")
    model = ORTModelForFeatureExtraction.from_pretrained(str(MODEL_PATH), export=True)
    model.save_pretrained(str(OUT_DIR))

    tokenizer = AutoTokenizer.from_pretrained(str(MODEL_PATH))
    tokenizer.save_pretrained(str(OUT_DIR))

    print("Quantizing to int8...")
    quantize_dynamic(
        str(OUT_DIR / "model.onnx"),
        str(onnx_dir / "model_quantized.onnx"),
        weight_type=QuantType.QInt8,
    )

    # transformers.js loads from onnx/; drop the unquantized copy to keep the
    # static site small (fp32 is ~127 MB).
    (OUT_DIR / "model.onnx").unlink()

    for f in sorted(OUT_DIR.rglob("*")):
        if f.is_file():
            print(f"  {f.relative_to(OUT_DIR)}: {f.stat().st_size / 1024 / 1024:.1f} MB")
    print(f"\nExported ONNX model to {OUT_DIR}")


if __name__ == "__main__":
    export()
