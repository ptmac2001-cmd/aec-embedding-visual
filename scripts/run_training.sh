#!/bin/bash
set -e

echo "=== AEC Embedding Model Training Pipeline ==="
echo ""

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PROJECT_DIR"

source .venv/bin/activate
cd backend

echo "Step 1/4: Collecting AEC training data..."
python -m training.collect_data

echo ""
echo "Step 2/4: Generating training pairs..."
python -m training.build_pairs

echo ""
echo "Step 3/4: Training the model..."
python -m training.train

echo ""
echo "Step 4/4: Generating visualization data..."
python -m training.reduce_dimensions

echo ""
echo "=== Training Pipeline Complete ==="
echo "Run ./start.command to launch the application"
