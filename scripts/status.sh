#!/bin/bash

# Status Check - Shows what's running

echo "IoT Air Quality System - Status Check"
echo "========================================="
echo ""

# Check backend
if pgrep -f "node.*server.js" > /dev/null; then
    echo "Backend Server: RUNNING on port 3000"
else
    echo "Backend Server: NOT RUNNING"
    echo "  Start with: ./start-full-stack.sh"
fi

# Check Expo
if pgrep -f "expo start" > /dev/null; then
    echo "Mobile App: RUNNING"
else
    echo "Mobile App: NOT RUNNING"
    echo "  Start with: npx expo start"
fi

echo ""
echo "========================================="
echo "Quick Commands:"
echo "  ./start-full-stack.sh   - Start backend"
echo "  ./scripts/clean.sh      - Stop all"
echo "  ./scripts/status.sh     - Check status"
echo "========================================="
