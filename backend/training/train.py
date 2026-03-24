"""
AEC Embedding Model Training Script

Fine-tunes BAAI/bge-small-en-v1.5 on AEC contrastive pairs using
MultipleNegativesRankingLoss from sentence-transformers.
"""

import json
import sys
from pathlib import Path

import torch
from sentence_transformers import InputExample, SentenceTransformer, losses
from sentence_transformers.evaluation import EmbeddingSimilarityEvaluator
from torch.utils.data import DataLoader

DATA_DIR = Path(__file__).parent.parent.parent / "data"
PROCESSED_DIR = DATA_DIR / "processed"
MODEL_DIR = DATA_DIR / "models"

BASE_MODEL = "BAAI/bge-small-en-v1.5"
OUTPUT_MODEL = "aec-bge-small-v1"

# Training hyperparameters
BATCH_SIZE = 64
EPOCHS = 4
LEARNING_RATE = 2e-5
WARMUP_RATIO = 0.1


def get_device() -> str:
    """Detect the best available device."""
    if torch.backends.mps.is_available():
        return "mps"
    elif torch.cuda.is_available():
        return "cuda"
    return "cpu"


def load_pairs(path: Path) -> list[InputExample]:
    """Load training pairs from JSONL."""
    examples = []
    with open(path) as f:
        for line in f:
            pair = json.loads(line)
            examples.append(InputExample(texts=[pair["anchor"], pair["positive"]]))
    return examples


def load_eval_pairs(path: Path) -> tuple[list[str], list[str], list[float]]:
    """Load evaluation pairs. Assign score=1.0 for all positive pairs."""
    sentences1, sentences2, scores = [], [], []
    with open(path) as f:
        for line in f:
            pair = json.loads(line)
            sentences1.append(pair["anchor"])
            sentences2.append(pair["positive"])
            scores.append(1.0)
    return sentences1, sentences2, scores


def train():
    """Run the training pipeline."""
    device = get_device()
    print(f"Using device: {device}")

    # Load model
    print(f"\nLoading base model: {BASE_MODEL}")
    model = SentenceTransformer(BASE_MODEL, device=device)
    print(f"  Embedding dimension: {model.get_sentence_embedding_dimension()}")

    # Load data
    train_path = PROCESSED_DIR / "pairs.jsonl"
    eval_path = PROCESSED_DIR / "eval_pairs.jsonl"

    if not train_path.exists():
        print(f"Error: Training data not found at {train_path}")
        print("Run collect_data.py and build_pairs.py first.")
        sys.exit(1)

    print(f"\nLoading training data from {train_path}")
    train_examples = load_pairs(train_path)
    print(f"  Training examples: {len(train_examples)}")

    # Dataloader
    train_dataloader = DataLoader(train_examples, shuffle=True, batch_size=BATCH_SIZE)

    # Loss function
    train_loss = losses.MultipleNegativesRankingLoss(model=model)

    # Evaluator
    evaluator = None
    if eval_path.exists():
        print(f"Loading evaluation data from {eval_path}")
        s1, s2, scores = load_eval_pairs(eval_path)
        evaluator = EmbeddingSimilarityEvaluator(s1, s2, scores)
        print(f"  Evaluation examples: {len(s1)}")

    # Output path
    output_path = MODEL_DIR / OUTPUT_MODEL
    output_path.mkdir(parents=True, exist_ok=True)

    # Calculate warmup steps
    total_steps = len(train_dataloader) * EPOCHS
    warmup_steps = int(total_steps * WARMUP_RATIO)
    print(f"\nTraining configuration:")
    print(f"  Epochs: {EPOCHS}")
    print(f"  Batch size: {BATCH_SIZE}")
    print(f"  Learning rate: {LEARNING_RATE}")
    print(f"  Total steps: {total_steps}")
    print(f"  Warmup steps: {warmup_steps}")
    print(f"  Output: {output_path}")

    # Train
    print(f"\nStarting training...")
    model.fit(
        train_objectives=[(train_dataloader, train_loss)],
        evaluator=evaluator,
        epochs=EPOCHS,
        warmup_steps=warmup_steps,
        optimizer_params={"lr": LEARNING_RATE},
        evaluation_steps=500,
        output_path=str(output_path),
        save_best_model=True if evaluator else False,
        show_progress_bar=True,
    )

    # Save final model
    model.save(str(output_path))
    print(f"\nModel saved to {output_path}")

    # Quick sanity check
    print("\nSanity check - similarity between related terms:")
    test_pairs = [
        ("reinforced concrete beam", "steel reinforcement in concrete"),
        ("HVAC ductwork", "air handling unit"),
        ("structural steel column", "plumbing fixture"),
        ("curtain wall system", "exterior glazing facade"),
        ("foundation footing", "rooftop solar panel"),
    ]
    for a, b in test_pairs:
        embs = model.encode([a, b], normalize_embeddings=True)
        sim = float(embs[0] @ embs[1])
        print(f"  '{a}' <-> '{b}': {sim:.4f}")


if __name__ == "__main__":
    train()
