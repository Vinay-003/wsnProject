require('dotenv').config();
const express = require('express');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');
const mongoose = require('mongoose');
const Station = require('./models/Station');
const Reading = require('./models/Reading');

const PORT = process.env.PORT || 3000;
const MONGO_URI = process.env.MONGO_URI;

// ============================================
// AQI CALCULATION
// ============================================

function calculateAQI(co2, co = 0, no2 = 0) {
  function calculateSubIndex(concentration, ranges, categoryIndex = 0) {
    const aqiRanges = [
      { min: 0, max: 50 },
      { min: 51, max: 100 },
      { min: 101, max: 150 },
      { min: 151, max: 200 },
      { min: 201, max: 300 },
      { min: 301, max: 500 },
    ];

    const range = ranges[categoryIndex];
    const aqiRange = aqiRanges[categoryIndex];

    if (concentration < range.min) {
      if (categoryIndex > 0) return calculateSubIndex(concentration, ranges, categoryIndex - 1);
      return aqiRange.min;
    }

    if (concentration > range.max) {
      if (categoryIndex < ranges.length - 1) return calculateSubIndex(concentration, ranges, categoryIndex + 1);
      return aqiRange.max;
    }

    const concentrationRange = range.max - range.min;
    const aqiRangeSpan = aqiRange.max - aqiRange.min;
    const ratio = (concentration - range.min) / concentrationRange;
    return aqiRange.min + (ratio * aqiRangeSpan);
  }

  const co2Ranges = [
    { min: 0, max: 350 }, { min: 351, max: 450 }, { min: 451, max: 600 },
    { min: 601, max: 1000 }, { min: 1001, max: 2500 }, { min: 2501, max: 5000 },
  ];

  const coRanges = [
    { min: 0, max: 0.87 }, { min: 0.88, max: 1.75 }, { min: 1.76, max: 8.73 },
    { min: 8.74, max: 14.85 }, { min: 14.86, max: 29.7 }, { min: 29.8, max: 100 },
  ];

  const no2Ranges = [
    { min: 0, max: 0.021 }, { min: 0.022, max: 0.042 }, { min: 0.043, max: 0.095 },
    { min: 0.096, max: 0.149 }, { min: 0.150, max: 0.213 }, { min: 0.214, max: 1.0 },
  ];

  const co2AQI = calculateSubIndex(co2, co2Ranges);
  const coAQI = calculateSubIndex(co, coRanges);
  const no2AQI = calculateSubIndex(no2, no2Ranges);

  return Math.round(Math.max(0, Math.min(500, Math.max(co2AQI, coAQI, no2AQI))));
}

// ============================================
// MONGOOSE CONNECTION
// ============================================

mongoose.connect(MONGO_URI)
  .then(() => console.log('Connected to MongoDB'))
  .catch((err) => {
    console.error('MongoDB connection error:', err.message);
    process.exit(1);
  });

// ============================================
// HELPERS
// ============================================

function mapReading(doc) {
  if (!doc) return null;
  const { _id, __v, ...rest } = doc;
  return { id: _id.toString(), ...rest };
}

// ============================================
// EXPRESS + SOCKET.IO SETUP
// ============================================

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] }
});

io.on('connection', (socket) => {
  console.log(`WebSocket client connected: ${socket.id}`);

  socket.on('join-station', (stationId) => {
    socket.join(`station:${stationId}`);
    console.log(`Client ${socket.id} joined station: ${stationId}`);
    socket.emit('joined', { stationId, timestamp: new Date().toISOString() });
  });

  socket.on('leave-station', (stationId) => {
    socket.leave(`station:${stationId}`);
    console.log(`Client ${socket.id} left station: ${stationId}`);
  });

  socket.on('disconnect', () => {
    console.log(`WebSocket client disconnected: ${socket.id}`);
  });
});

app.use(cors());
app.use(express.json());

// ============================================
// HEALTH CHECK
// ============================================

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ============================================
// SENSOR DATA INGESTION (auto-registration)
// ============================================

app.post('/api/sensor-data', async (req, res) => {
  try {
    const { stationId, co2, co = 0, no2 = 0, temperature, humidity } = req.body;

    if (!stationId || typeof co2 !== 'number' || typeof temperature !== 'number' || typeof humidity !== 'number') {
      return res.status(400).json({ error: 'stationId, co2, temperature, humidity are required' });
    }

    // Auto-register station if it doesn't exist
    await Station.findOneAndUpdate(
      { stationId },
      { $setOnInsert: { stationId, createdAt: new Date() } },
      { upsert: true, returnDocument: 'after' }
    );

    // Calculate AQI server-side
    const aqi = calculateAQI(co2, co, no2);

    // Store reading
    const reading = await Reading.create({
      stationId,
      aqi,
      co2,
      co,
      no2,
      temperature,
      humidity,
    });

    // Emit real-time update to WebSocket clients
    const roomName = `station:${stationId}`;
    const clientsInRoom = io.sockets.adapter.rooms.get(roomName);
    if (clientsInRoom && clientsInRoom.size > 0) {
      io.to(roomName).emit('newReading', {
        stationId,
        reading,
        timestamp: new Date().toISOString(),
      });
    }

    console.log(`Reading stored: station=${stationId} aqi=${aqi} co2=${co2}`);
    res.status(201).json({ reading: mapReading(reading.toObject()) });
  } catch (error) {
    console.error('Error storing sensor data:', error);
    res.status(500).json({ error: 'Failed to store reading' });
  }
});

// ============================================
// STATION ENDPOINTS
// ============================================

// List all stations with their latest reading
app.get('/api/stations', async (_req, res) => {
  try {
    const stations = await Station.find().sort({ createdAt: -1 }).lean();

    const result = await Promise.all(
      stations.map(async (station) => {
        const lastReading = await Reading.findOne({ stationId: station.stationId })
          .sort({ timestamp: -1 })
          .lean();

        return {
          stationId: station.stationId,
          createdAt: station.createdAt,
          lastReading: mapReading(lastReading),
        };
      })
    );

    res.json({ stations: result });
  } catch (error) {
    console.error('Error fetching stations:', error);
    res.status(500).json({ error: 'Failed to fetch stations' });
  }
});

// Get latest single reading for a station
app.get('/api/stations/:stationId/latest', async (req, res) => {
  try {
    const { stationId } = req.params;

    const reading = await Reading.findOne({ stationId })
      .sort({ timestamp: -1 })
      .lean();

    res.json({ reading: mapReading(reading) });
  } catch (error) {
    console.error('Error fetching latest reading:', error);
    res.status(500).json({ error: 'Failed to fetch reading' });
  }
});

// Get historical readings for a station
app.get('/api/stations/:stationId/readings', async (req, res) => {
  try {
    const { stationId } = req.params;
    const { limit = '50', startTime, endTime } = req.query;

    const query = { stationId };

    if (startTime || endTime) {
      query.timestamp = {};
      if (startTime) query.timestamp.$gte = new Date(startTime);
      if (endTime) query.timestamp.$lte = new Date(endTime);
    }

    const readings = await Reading.find(query)
      .sort({ timestamp: 1 })
      .limit(Math.min(parseInt(limit, 10) || 50, 500))
      .lean();

    res.json({ readings: readings.map(mapReading) });
  } catch (error) {
    console.error('Error fetching readings:', error);
    res.status(500).json({ error: 'Failed to fetch readings' });
  }
});

// ============================================
// START SERVER
// ============================================

server.listen(PORT, '0.0.0.0', () => {
  console.log('IoT Air Quality Monitoring System');
  console.log(`Server running on http://0.0.0.0:${PORT}`);
  console.log('');
  console.log('Endpoints:');
  console.log('  GET  /api/health');
  console.log('  POST /api/sensor-data');
  console.log('  GET  /api/stations');
  console.log('  GET  /api/stations/:stationId/latest');
  console.log('  GET  /api/stations/:stationId/readings');
});

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('\nShutting down...');
  await mongoose.disconnect();
  process.exit(0);
});
