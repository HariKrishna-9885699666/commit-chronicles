#!/bin/bash

# Commit Chronicles - Start All Services
echo "🏰 Starting Commit Chronicles..."

# Check if Redis is running
if ! redis-cli ping > /dev/null 2>&1; then
    echo "📦 Starting Redis..."
    
    # Try to start Redis as a service first (macOS)
    if command -v brew &> /dev/null; then
        brew services start redis 2>/dev/null || redis-server --daemonize yes
    else
        redis-server --daemonize yes
    fi
    
    # Wait for Redis to be ready
    for i in {1..10}; do
        if redis-cli ping > /dev/null 2>&1; then
            echo "✅ Redis is running"
            break
        fi
        echo "⏳ Waiting for Redis to start... ($i/10)"
        sleep 1
    done
fi

# Final check
if ! redis-cli ping > /dev/null 2>&1; then
    echo "❌ Failed to start Redis. Please start it manually:"
    echo "   brew services start redis"
    echo "   OR"
    echo "   redis-server"
    exit 1
fi

echo "✅ Redis is running"

# Check if Python venv exists
if [ ! -d "apps/backend/venv" ]; then
    echo "🐍 Creating Python virtual environment..."
    cd apps/backend
    python3 -m venv venv
    source venv/bin/activate
    pip install -r requirements.txt
    cd ../..
fi

# Check if node_modules exists
if [ ! -d "node_modules" ]; then
    echo "📦 Installing root dependencies..."
    npm install
fi

if [ ! -d "apps/frontend/node_modules" ]; then
    echo "📦 Installing frontend dependencies..."
    cd apps/frontend
    npm install
    cd ../..
fi

# Start all services
echo "🚀 Starting all services..."
npm run dev
