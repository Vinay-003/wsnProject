# IoT Air Quality Monitoring System

Real-time air quality dashboard. An ESP8266 device sends sensor data to a Node.js backend (MongoDB Atlas), and an Expo mobile app displays live readings, AQI gauges, and historical charts.

---

## Architecture

```
ESP8266 (physical device)
    │  POST /api/sensor-data
    ▼
┌──────────────────────────┐
│  Backend (Node.js)       │  ← runs on your laptop
│  Express + Socket.IO     │
│  MongoDB Atlas (cloud)   │
└──────────┬───────────────┘
           │  GET /api/stations, /readings
           ▼
┌──────────────────────────┐
│  Mobile App (Expo RN)    │  ← runs on your phone
│  Stations List → Detail  │
│  AQI Gauge, Charts       │
└──────────────────────────┘
```

---

## Prerequisites

| What | Why |
|------|-----|
| Node.js 18+ | Runs backend + Expo |
| npm | Installs dependencies |
| Expo Go app | On your phone (Android or iOS) |
| Same Wi-Fi | Phone and laptop must be on the same network |
| MongoDB Atlas | Already configured in `.env` |

---

## Step 1: Install Dependencies

```bash
cd /home/mylappy/Desktop/cnproject/project
npm install
```

---

## Step 2: Configure `.env`

The `.env` file has two values:

```bash
EXPO_PUBLIC_API_BASE=http://YOUR_LAPTOP_IP:3000   # ← must match your LAN IP
MONGO_URI=mongodb+srv://...                        # ← already configured
```

**Find your laptop's IP:**

```bash
hostname -I | awk '{print $1}'
```

If your IP is `192.168.1.14`, set:

```bash
EXPO_PUBLIC_API_BASE=http://192.168.1.14:3000
```

> **Important:** Do NOT use `localhost` or `127.0.0.1` — your phone can't reach that.

---

## Step 3: Start the Backend (Terminal 1)

```bash
./start-full-stack.sh
```

Or manually:

```bash
node backend/server.js
```

You should see:

```
Connected to MongoDB
Server running on http://0.0.0.0:3000
```

To verify it's working, open in a browser:

```
http://YOUR_IP:3000/api/health
```

Should return: `{"status":"ok","timestamp":"..."}`

---

## Step 4: Start the Mobile App (Terminal 2)

```bash
npx expo start --tunnel
```

This shows a QR code in the terminal.

**On your phone:**
1. Open the **Expo Go** app
2. Scan the QR code
3. The app loads

---

## Step 5: Send Test Data

Before the app shows anything, you need to send sensor data. The ESP8266 does this automatically, but you can test with `curl`:

### Option A: From Terminal

```bash
# Send one reading
curl -X POST http://YOUR_IP:3000/api/sensor-data \
  -H "Content-Type: application/json" \
  -d '{"stationId":"ESP8266_Room1","co2":450,"temperature":25.5,"humidity":60}'

# Send another reading (different values)
curl -X POST http://YOUR_IP:3000/api/sensor-data \
  -H "Content-Type: application/json" \
  -d '{"stationId":"ESP8266_Room1","co2":800,"temperature":28.3,"humidity":55}'

# Add a second station
curl -X POST http://YOUR_IP:3000/api/sensor-data \
  -H "Content-Type: application/json" \
  -d '{"stationId":"ESP8266_Outdoor","co2":350,"temperature":22,"humidity":65}'
```

### Option B: From Browser (if you have a REST client extension)

```
POST http://YOUR_IP:3000/api/sensor-data
Content-Type: application/json

{
  "stationId": "ESP8266_Room1",
  "co2": 450,
  "temperature": 25.5,
  "humidity": 60
}
```

### Option C: Loop to simulate continuous data

```bash
for i in $(seq 1 20); do
  CO2=$((300 + RANDOM % 1500))
  TEMP=$((20 + RANDOM % 10))
  HUM=$((40 + RANDOM % 40))
  curl -s -X POST http://YOUR_IP:3000/api/sensor-data \
    -H "Content-Type: application/json" \
    -d "{\"stationId\":\"ESP8266_Room1\",\"co2\":$CO2,\"temperature\":$TEMP,\"humidity\":$HUM}"
  echo " Reading $i sent (CO2=$CO2)"
  sleep 2
done
```

---

## What You'll See in the App

### Stations List (Home Screen)

- All registered stations shown as cards
- Each card: station ID, AQI badge (colored), CO₂, Temperature, Humidity
- Green dot = has recent data, Grey dot = stale
- Pull down to refresh
- Tap a card to see details

### Station Details (tap a card)

- **Header**: Station name, AQI status, last update time
- **AQI Gauge**: Semi-circular SVG gauge (0–500)
- **6 Metric Cards**: AQI, CO₂, CO, NO₂, Temperature, Humidity
- **Pollutant Sub-Indices**: Individual AQI per pollutant with dominant indicator
- **Historical Charts**: SVG line charts with time filters (Hour / Day / Week / Month)
- **Min / Avg / Max / Current** statistics
- Polls for new data every 5 seconds

---

## ESP8266 Setup

Your ESP8266 code should send a POST request to:

```
http://YOUR_LAPTOP_IP:3000/api/sensor-data
```

With JSON body:

```json
{
  "stationId": "ESP8266_Room1",
  "co2": 450,
  "temperature": 25.5,
  "humidity": 60
}
```

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `stationId` | String | Yes | Unique name for your device. Auto-creates on first POST. |
| `co2` | Number | Yes | CO₂ concentration in ppm |
| `temperature` | Number | Yes | Temperature in °C |
| `humidity` | Number | Yes | Relative humidity in % |
| `co` | Number | No | CO in ppm (default 0) |
| `no2` | Number | No | NO₂ in ppm (default 0) |

The server calculates AQI automatically — the device doesn't need to.

---

## API Endpoints

| Method | Route | Description |
|--------|-------|-------------|
| `GET` | `/api/health` | Health check |
| `POST` | `/api/sensor-data` | Send sensor reading (auto-creates station) |
| `GET` | `/api/stations` | List all stations with latest reading |
| `GET` | `/api/stations/:stationId/latest` | Get latest reading for a station |
| `GET` | `/api/stations/:stationId/readings?limit=50` | Get historical readings |

---

## Troubleshooting

### Mobile app shows "No Stations Yet"
- You haven't sent any sensor data yet. Run the curl commands above.

### Mobile app can't connect to backend
- Make sure backend is running (`node backend/server.js`)
- Verify `.env` has your laptop's LAN IP (not `localhost`)
- Test from phone browser: `http://YOUR_IP:3000/api/health`
- Check firewall allows inbound TCP port 3000
- Phone and laptop must be on the same Wi-Fi network

### `npm start` gives "command not found"
- Use `npx expo start --tunnel` instead

### Backend says "MongoDB connection error"
- Check that `MONGO_URI` in `.env` is correct
- Verify MongoDB Atlas cluster is running (not paused)
- Check your IP is whitelisted in Atlas Network Access

### Expo tunnel is slow
- Use `npx expo start` (without `--tunnel`) if on same Wi-Fi
- `--tunnel` is only needed if phone and laptop are on different networks

### Restart everything fresh

```bash
# Kill all processes
pkill -f "node.*server.js" 2>/dev/null
pkill -f "expo start" 2>/dev/null
fuser -k 3000/tcp 2>/dev/null

# Restart backend
node backend/server.js

# In another terminal
npx expo start --tunnel
```

---

## Scripts

| Script | What it does |
|--------|-------------|
| `./start-full-stack.sh` | Auto-detects IP, updates `.env`, starts backend |
| `./scripts/status.sh` | Shows which processes are running |
| `./scripts/clean.sh` | Kills all running processes |
| `./scripts/fresh-start.sh` | Guided setup from scratch |

---

## Tech Stack

- **Frontend**: Expo SDK 54, React Native, TypeScript, Expo Router
- **Backend**: Node.js, Express, Socket.IO, Mongoose
- **Database**: MongoDB Atlas
- **Charts**: react-native-svg (custom polyline charts + arc gauges)
- **AQI**: Server-side calculation based on pollutant breakpoints

---

## Project Structure

```
project/
├── app/
│   ├── _layout.tsx              # Root navigation (Stack)
│   ├── (tabs)/
│   │   ├── _layout.tsx          # Tab bar (Stations tab)
│   │   └── index.tsx            # Stations List screen
│   └── station/
│       └── [id].tsx             # Station Details screen
├── components/
│   ├── historical-data-analysis.tsx   # Chart + time filters
│   ├── parallax-scroll-view.tsx
│   ├── themed-text.tsx
│   └── themed-view.tsx
├── utils/
│   └── aqiCalculator.ts         # AQI sub-index logic
├── backend/
│   ├── server.js                # Express API + Socket.IO
│   └── models/
│       ├── Station.js           # Mongoose Station model
│       └── Reading.js           # Mongoose Reading model
├── .env                         # MONGO_URI + API_BASE
├── start-full-stack.sh
└── package.json
```
