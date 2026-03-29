# IoT Air Quality Monitoring System

Full-stack IoT air-quality platform with:
- Expo React Native mobile app
- Node.js backend (REST + WebSocket)
- MQTT broker/subscriber pipeline
- NodeMCU sensor simulator

This project lets you create channels, stream sensor readings (CO2, temperature, humidity), compute AQI, and view live + historical metrics on mobile.

## 1. What This Project Does

The system simulates a real IoT monitoring architecture:
- A simulated NodeMCU device publishes sensor readings.
- Backend validates channel/API keys and stores readings.
- AQI is calculated from pollutant values.
- WebSocket pushes new readings to subscribed mobile clients in real time.
- Mobile app visualizes current conditions and trends.

## 2. Architecture Overview

Main components:
- Mobile app: `app/`, `components/`, `hooks/`
- API server: `backend/server.js`
- MQTT broker: `backend/mqtt-broker.js`
- MQTT subscriber bridge: `backend/mqtt-subscriber.js`
- Data layer: `backend/database.js` (JSON-backed local storage)
- Simulator: `simulator/nodemcu.js`

Data paths:
- HTTP ingestion path:
  1. Simulator -> `POST /api/sensor-data`
  2. Server validates write key, computes AQI, stores reading
  3. Server emits `newReading` via Socket.IO to channel room
- MQTT ingestion path:
  1. Simulator publishes to `sensors/<channelId>/readings`
  2. MQTT subscriber receives + parses payload
  3. Stores reading + forwards to WebSocket clients

## 3. Repository Structure

```text
project/
├── app/                        # Expo Router screens (login/register/tabs)
├── components/                 # UI and chart/gauge components
├── hooks/                      # Custom hooks (including WebSocket hook)
├── backend/
│   ├── server.js               # REST API + Socket.IO + simulator control
│   ├── mqtt-broker.js          # Local MQTT broker (Aedes)
│   ├── mqtt-subscriber.js      # MQTT -> DB -> WebSocket bridge
│   └── database.js             # Local JSON persistence
├── simulator/
│   ├── nodemcu.js              # Device simulator (HTTP/MQTT payload sender)
│   └── setup.js
├── scripts/
│   ├── fresh-start.sh          # Guided reset + setup helper
│   ├── status.sh               # Running-process check
│   └── clean.sh                # Stop services + clean data
├── start-full-stack.sh         # Starts MQTT broker + backend server
└── .env                        # Mobile API base URL
```

## 4. Prerequisites

- Node.js 18+ recommended
- npm
- Expo Go app on your phone (Android/iOS)
- Phone and development machine on same Wi-Fi (for LAN mode)

## 5. Environment Setup

Create/update `.env`:

```bash
EXPO_PUBLIC_API_BASE=http://<YOUR_LOCAL_IP>:3000
```

Example:

```bash
EXPO_PUBLIC_API_BASE=http://192.168.1.14:3000
```

Important:
- For phone testing, do not use `localhost`.
- If your IP changes, update `.env` and restart Expo.

## 6. Install Dependencies

```bash
npm install
```

## 7. Run the System (Recommended)

### Terminal 1: Start backend stack

```bash
./start-full-stack.sh
```

This launches:
- MQTT broker (`backend/mqtt-broker.js`) in background
- Main backend server (`backend/server.js`) in foreground

### Terminal 2: Start Expo for phone

```bash
npx expo start --tunnel
```

Then:
- Open Expo Go on phone
- Scan QR code

## 8. App First-Run Flow

1. Register user in app.
2. Login.
3. Create a channel.
4. Keep channel ID and write API key (used by simulator).
5. Open dashboard and subscribe to channel data.

## 9. Start Sensor Simulator

You can start simulator either from app UI controls or manually.

Manual command:

```bash
CHANNEL_ID=<channel_id> \
WRITE_API_KEY=<write_api_key> \
SERVER_URL=http://<YOUR_LOCAL_IP>:3000 \
node simulator/nodemcu.js
```

What simulator does:
- Generates periodic realistic sensor data
- Sends temperature/humidity/CO2 (+ optional pollutants)
- Enables end-to-end testing without hardware

## 10. Useful Scripts

Status:

```bash
./scripts/status.sh
```

Clean processes + local data:

```bash
./scripts/clean.sh
```

Guided fresh setup:

```bash
./scripts/fresh-start.sh
```

## 11. API and Realtime Interfaces

Common backend endpoints:
- `GET /api/health`
- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/channels/create`
- `GET /api/channels/user/:userId`
- `POST /api/sensor-data`
- `GET /api/channels/:channelId/readings`
- `GET /api/channels/:channelId/latest`
- `GET /api/websocket/stats`
- `GET /api/mqtt/stats`

WebSocket behavior:
- Client joins room with `join-channel`
- Server emits `newReading` on fresh data
- Client can leave room using `leave-channel`

## 12. Running on Physical Phone with Expo Go

Checklist:
- `.env` points to your machine LAN IP
- Backend running on port `3000`
- Expo running (`npx expo start --tunnel` recommended if LAN has restrictions)
- Phone + laptop online and reachable

If Expo opens but no data appears:
- Confirm `EXPO_PUBLIC_API_BASE` is reachable from phone browser:
  - `http://<YOUR_LOCAL_IP>:3000/api/health`
- Ensure firewall allows inbound TCP `3000`
- Restart Expo after `.env` changes
- Verify backend logs for API requests

## 13. Known Note About `npm run phone`

`package.json` currently defines:

```json
"phone": "./start-phone-testing.sh"
```

But `start-phone-testing.sh` is not present in this repository.

Use this instead:
- `./start-full-stack.sh` (backend)
- `npx expo start --tunnel` (mobile)

## 14. Tech Stack

- Expo + React Native + TypeScript
- Expo Router
- Express.js
- Socket.IO
- MQTT (`mqtt` + `aedes`)
- AsyncStorage

## 15. Development Notes

- AQI logic is implemented server-side in `backend/server.js`.
- Mobile app supports WebSocket mode with polling fallback behavior.
- Data persists locally (JSON file) for development/testing.

## 16. License

MIT
