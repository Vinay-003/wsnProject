#!/bin/bash
# Start the backend server

set -e

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$PROJECT_DIR"

echo ""
echo "IoT Air Quality Backend"
echo "========================"

# Check .env
if [ ! -f ".env" ]; then
    echo "ERROR: .env file not found!"
    echo "Create .env with:"
    echo "  EXPO_PUBLIC_API_BASE=http://YOUR_IP:3000"
    echo "  MONGO_URI=mongodb+srv://..."
    exit 1
fi

# Detect IP
IP=$(hostname -I | awk '{print $1}')
echo "Local IP:  $IP"
echo "API URL:   http://$IP:3000"
echo ""

# Update .env with current IP (preserve MONGO_URI line)
MONGO_LINE=$(grep "^MONGO_URI=" .env || true)
echo "EXPO_PUBLIC_API_BASE=http://$IP:3000" > .env
echo "$MONGO_LINE" >> .env
echo ".env updated with current IP"
echo ""

node backend/server.js
