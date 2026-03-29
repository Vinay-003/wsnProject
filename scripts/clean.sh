#!/bin/bash

# Quick Clean Script - Stops all processes

PROJECT_DIR="/home/mylappy/Desktop/cnproject/project"

echo "Cleaning up..."

# Kill all related processes
pkill -f "node.*server.js" 2>/dev/null && echo "Backend stopped"
pkill -f "expo start" 2>/dev/null && echo "Expo stopped"
pkill -f "expo-cli" 2>/dev/null
pkill -f "Metro" 2>/dev/null

sleep 2

echo ""
echo "All cleaned up!"
echo "Run: ./start-full-stack.sh to start backend"
echo "Run: npx expo start to start mobile app"
