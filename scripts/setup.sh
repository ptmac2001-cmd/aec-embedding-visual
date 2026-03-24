#!/bin/bash
set -e

echo "=== AEC Embedding Model Setup ==="
echo ""

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PROJECT_DIR"

# Python virtual environment
echo "1. Setting up Python virtual environment..."
if [ ! -d ".venv" ]; then
    python3 -m venv .venv
    echo "   Created .venv"
else
    echo "   .venv already exists"
fi

source .venv/bin/activate

echo "2. Installing Python dependencies..."
pip install -r backend/requirements.txt --quiet

# Node dependencies
echo "3. Installing frontend dependencies..."
cd frontend
npm install --silent
cd "$PROJECT_DIR"

# Create data directories
echo "4. Creating data directories..."
mkdir -p data/{raw,processed,models,viz}

# Copy env file
if [ ! -f ".env" ]; then
    cp .env.example .env
    echo "5. Created .env from .env.example"
else
    echo "5. .env already exists"
fi

echo ""
echo "=== Setup Complete ==="
echo ""
echo "Next steps:"
echo "  1. Collect training data:  cd backend && python -m training.collect_data"
echo "  2. Generate pairs:         cd backend && python -m training.build_pairs"
echo "  3. Train the model:        cd backend && python -m training.train"
echo "  4. Generate viz data:      cd backend && python -m training.reduce_dimensions"
echo "  5. Start the app:          ./start.command"
