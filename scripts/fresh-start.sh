#!/bin/bash

# IoT Air Quality Monitoring System - Fresh Start Script

set -e

PROJECT_DIR="/home/mylappy/Desktop/cnproject/project"
cd "$PROJECT_DIR"

echo "IoT Air Quality Monitoring System - Fresh Start"
echo "=================================================="
echo ""

# Step 1: Clean up old processes
echo "Step 1: Cleaning up old processes..."
pkill -f "node.*server.js" 2>/dev/null || true
pkill -f "expo start" 2>/dev/null || true
pkill -f "expo-cli" 2>/dev/null || true
sleep 2
echo "Old processes stopped"
echo ""

# Step 2: Check Node.js installation
echo "Step 2: Checking Node.js installation..."
if command -v node &> /dev/null; then
    NODE_VERSION=$(node --version)
    echo "Node.js installed: $NODE_VERSION"
else
    echo "ERROR: Node.js not found! Please install Node.js first."
    exit 1
fi
echo ""

# Step 3: Get IP address
echo "Step 3: Getting your IP address..."
IP_ADDRESS=$(hostname -I | awk '{print $1}')
if [ -z "$IP_ADDRESS" ]; then
    echo "WARNING: Could not detect IP address automatically"
    read -p "Enter your IP address manually: " IP_ADDRESS
fi
echo "Your IP address: $IP_ADDRESS"

# Update .env file (preserve DATABASE_URL)
if [ -f ".env" ]; then
    DB_URL=$(grep DATABASE_URL .env | head -1)
    echo "EXPO_PUBLIC_API_BASE=http://$IP_ADDRESS:3000" > .env
    echo "$DB_URL" >> .env
else
    echo "EXPO_PUBLIC_API_BASE=http://$IP_ADDRESS:3000" > .env
fi
echo ".env file updated"
echo ""

# Step 4: Install dependencies
echo "Step 4: Checking dependencies..."
if [ ! -d "node_modules" ]; then
    echo "Installing dependencies (this may take a few minutes)..."
    npm install
    echo "Dependencies installed"
else
    echo "Dependencies already installed"
fi
echo ""

# Step 5: Push Prisma schema
echo "Step 5: Syncing database schema..."
npx prisma db push 2>/dev/null && echo "Database schema synced" || echo "WARNING: Could not sync database schema"
echo ""

# Step 6: Instructions
echo "=================================================="
echo "Setup Complete!"
echo "=================================================="
echo ""
echo "Next Steps:"
echo ""
echo "1. Start Backend Server (in a NEW terminal):"
echo "   cd $PROJECT_DIR"
echo "   node backend/server.js"
echo ""
echo "2. Start Mobile App (in ANOTHER NEW terminal):"
echo "   cd $PROJECT_DIR"
echo "   npm start"
echo ""
echo "3. On your phone:"
echo "   - Open Expo Go app"
echo "   - Scan the QR code"
echo "   - View all connected stations"
echo "   - Tap a station to see live data and charts"
echo ""
echo "4. Send test data from ESP8266:"
echo "   POST http://$IP_ADDRESS:3000/api/sensor-data"
echo "   Body: {\"stationId\":\"NodeMCU_01\",\"co2\":450,\"temperature\":25,\"humidity\":60}"
echo ""
echo "=================================================="
echo ""

# Ask if user wants to start backend now
read -p "Do you want to start the backend server now? (y/n): " -n 1 -r
echo ""
if [[ $REPLY =~ ^[Yy]$ ]]; then
    echo ""
    echo "Starting backend server..."
    echo ""
    node backend/server.js
fi
