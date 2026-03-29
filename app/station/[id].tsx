import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View, ActivityIndicator, ScrollView, Pressable, useColorScheme } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import ParallaxScrollView from '@/components/parallax-scroll-view';
import Svg, { Path, Text as SvgText } from 'react-native-svg';
import { useLocalSearchParams } from 'expo-router';
import HistoricalDataAnalysis from '@/components/historical-data-analysis';
import { calculatePollutantAQI, getAQIStatus as getDetailedAQIStatus } from '@/utils/aqiCalculator';

const API_BASE = process.env.EXPO_PUBLIC_API_BASE || 'http://localhost:3000';
const POLL_INTERVAL_MS = 5000;
const HISTORY_LIMIT = 50;

interface Reading {
  id: string;
  stationId: string;
  aqi: number;
  co2: number;
  co: number;
  no2: number;
  temperature: number;
  humidity: number;
  timestamp: string;
}

function getAQIStatus(aqi?: number) {
  if (aqi == null || isNaN(aqi)) return { label: 'Unknown', color: '#9E9E9E' };
  if (aqi <= 50) return { label: 'Good', color: '#2ecc71' };
  if (aqi <= 100) return { label: 'Moderate', color: '#f1c40f' };
  if (aqi <= 150) return { label: 'Unhealthy (SG)', color: '#e67e22' };
  if (aqi <= 200) return { label: 'Unhealthy', color: '#e74c3c' };
  if (aqi <= 300) return { label: 'Very Unhealthy', color: '#8e44ad' };
  return { label: 'Hazardous', color: '#7f0000' };
}

// --- Gauge Component ---
function describeArc(x: number, y: number, r: number, startAngleDeg: number, endAngleDeg: number) {
  const start = polarToCartesian(x, y, r, endAngleDeg);
  const end = polarToCartesian(x, y, r, startAngleDeg);
  const largeArcFlag = endAngleDeg - startAngleDeg <= 180 ? '0' : '1';
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x} ${end.y}`;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const angleRad = (angleDeg - 90) * Math.PI / 180.0;
  return { x: cx + r * Math.cos(angleRad), y: cy + r * Math.sin(angleRad) };
}

const Gauge: React.FC<{ value?: number; color?: string }> = ({ value, color = '#2ecc71' }) => {
  const size = 140;
  const radius = size / 2 - 12;
  const strokeWidth = 10;
  const cx = size / 2;
  const cy = size / 2;
  const safeValue = (value == null || isNaN(value)) ? 0 : Math.min(500, Math.max(0, value));
  const pct = safeValue / 500;
  const startAngle = Math.PI;
  const endAngle = Math.PI * (1 - pct);
  const x1 = cx + radius * Math.cos(startAngle);
  const y1 = cy + radius * Math.sin(startAngle);
  const x2 = cx + radius * Math.cos(endAngle);
  const y2 = cy + radius * Math.sin(endAngle);
  const largeArc = pct > 0.5 ? 1 : 0;
  const backgroundPath = describeArc(cx, cy, radius, 180, 0);
  const valuePath = pct > 0.01
    ? `M ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 0 ${x2} ${y2}`
    : '';

  return (
    <View style={{ width: size, height: size / 2 + 20, alignItems: 'center' }}>
      <Svg width={size} height={size / 2 + 10}>
        <Path d={backgroundPath} stroke="#e0e0e0" strokeWidth={strokeWidth} fill="none" strokeLinecap="round" />
        {valuePath && <Path d={valuePath} stroke={color} strokeWidth={strokeWidth} fill="none" strokeLinecap="round" />}
      </Svg>
      <ThemedText style={{ position: 'absolute', top: size / 4 - 4, fontSize: 18, fontWeight: 'bold' }}>
        {value != null && !isNaN(value) ? value.toFixed(0) : '--'}
      </ThemedText>
    </View>
  );
};

// --- Metric Card ---
const MetricCard: React.FC<{ title: string; value?: number; unit: string; color?: string; subtitle?: string }> =
  ({ title, value, unit, color, subtitle }) => (
    <ThemedView style={[styles.metricCard, { borderColor: color || '#ccc' }]}>
      <ThemedText type="defaultSemiBold" style={{ color }}>{title}</ThemedText>
      <ThemedText type="title" style={{ color }}>
        {value != null && !isNaN(value) ? value.toFixed(1) : '--'}<ThemedText type="default" style={{ fontSize: 16 }}> {unit}</ThemedText>
      </ThemedText>
      {!!subtitle && <ThemedText style={{ color, fontSize: 12 }}>{subtitle}</ThemedText>}
    </ThemedView>
  );

export default function StationDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const stationId = Array.isArray(id) ? id[0] : id;

  const [latest, setLatest] = useState<Reading | null>(null);
  const [history, setHistory] = useState<Reading[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  const fetchLatest = useCallback(async () => {
    if (!stationId) return;
    try {
      const resp = await fetch(`${API_BASE}/api/stations/${encodeURIComponent(stationId)}/latest`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json() as { reading: Reading | null };
      if (data.reading) setLatest(data.reading);
    } catch (e: any) {
      console.error('Failed to fetch latest:', e.message);
    }
  }, [stationId]);

  const fetchHistory = useCallback(async (opts: { showLoader?: boolean } = {}) => {
    if (!stationId) return;
    try {
      if (opts.showLoader) setLoading(true);
      setError(null);
      const resp = await fetch(`${API_BASE}/api/stations/${encodeURIComponent(stationId)}/readings?limit=${HISTORY_LIMIT}`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json() as { readings: Reading[] };
      const sorted = [...data.readings].sort(
        (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
      );
      setHistory(sorted.slice(-HISTORY_LIMIT));
      if (sorted.length > 0) setLatest(sorted[sorted.length - 1]);
    } catch (e: any) {
      setError(e.message || 'Failed to load data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [stationId]);

  // Initial load
  useEffect(() => {
    fetchHistory({ showLoader: true });
  }, [fetchHistory]);

  // Polling every 5 seconds
  useEffect(() => {
    timerRef.current = setInterval(fetchLatest, POLL_INTERVAL_MS);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [fetchLatest]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchHistory();
  }, [fetchHistory]);

  const status = getAQIStatus(latest?.aqi);

  return (
    <ParallaxScrollView
      headerBackgroundColor={{ light: status.color + '20', dark: status.color + '40' }}
      headerImage={
        <View style={[styles.headerContainer, { backgroundColor: status.color }]}>
          <ThemedText type="title" style={styles.headerTitle}>{stationId}</ThemedText>
          <ThemedText style={styles.headerSubtitle}>{status.label}</ThemedText>
          <ThemedText style={styles.headerTime}>
            {latest ? new Date(latest.timestamp).toLocaleTimeString() : '—'}
          </ThemedText>
        </View>
      }
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      {/* Live Air Quality */}
      <ThemedView style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <ThemedText type="title">Live Air Quality</ThemedText>
          <Pressable onPress={() => fetchHistory({ showLoader: true })} style={styles.refreshBtn}>
            <ThemedText style={{ fontSize: 12 }}>Refresh</ThemedText>
          </Pressable>
        </View>

        {loading && !history.length ? (
          <View style={styles.centerRow}><ActivityIndicator /><ThemedText style={{ marginLeft: 8 }}>Loading...</ThemedText></View>
        ) : error ? (
          <View style={styles.errorBox}>
            <ThemedText style={{ color: '#fff' }}>{error}</ThemedText>
            <Pressable onPress={() => fetchHistory({ showLoader: true })} style={styles.retryBtn}>
              <ThemedText style={{ color: '#fff' }}>Retry</ThemedText>
            </Pressable>
          </View>
        ) : (
          <>
            <View style={styles.cardsRow}>
              <MetricCard title="AQI" value={latest?.aqi} unit="" color={status.color} subtitle={status.label} />
              <MetricCard title="CO₂" value={latest?.co2} unit="ppm" color="#e74c3c" />
              <MetricCard title="CO" value={latest?.co} unit="ppm" color="#ff6b6b" />
              <MetricCard title="NO₂" value={latest?.no2} unit="ppm" color="#f39c12" />
              <MetricCard title="Temp" value={latest?.temperature} unit="°C" color="#3498db" />
              <MetricCard title="Humidity" value={latest?.humidity} unit="%" color="#9b59b6" />
            </View>

            {/* Pollutant Sub-Indices */}
            {latest && latest.co != null && latest.co2 != null && latest.no2 != null && (
              <View style={styles.subIndicesContainer}>
                <ThemedText type="defaultSemiBold" style={{ marginBottom: 8 }}>Pollutant Sub-Indices</ThemedText>
                <View style={styles.subIndicesRow}>
                  {(() => {
                    const aqiData = calculatePollutantAQI(latest.co, latest.co2, latest.no2);
                    const coStatus = getDetailedAQIStatus(aqiData.coAQI);
                    const co2Status = getDetailedAQIStatus(aqiData.co2AQI);
                    const no2Status = getDetailedAQIStatus(aqiData.no2AQI);

                    return (
                      <>
                        <View style={[styles.subIndexCard, { borderColor: coStatus.color }]}>
                          <ThemedText style={{ fontSize: 12, opacity: 0.7 }}>CO AQI</ThemedText>
                          <ThemedText type="title" style={{ color: coStatus.color }}>{aqiData.coAQI.toFixed(0)}</ThemedText>
                          <ThemedText style={{ fontSize: 10, color: coStatus.color }}>
                            {coStatus.label}{aqiData.dominant === 'CO' && ' 🔴'}
                          </ThemedText>
                        </View>
                        <View style={[styles.subIndexCard, { borderColor: co2Status.color }]}>
                          <ThemedText style={{ fontSize: 12, opacity: 0.7 }}>CO₂ AQI</ThemedText>
                          <ThemedText type="title" style={{ color: co2Status.color }}>{aqiData.co2AQI.toFixed(0)}</ThemedText>
                          <ThemedText style={{ fontSize: 10, color: co2Status.color }}>
                            {co2Status.label}{aqiData.dominant === 'CO2' && ' 🔴'}
                          </ThemedText>
                        </View>
                        <View style={[styles.subIndexCard, { borderColor: no2Status.color }]}>
                          <ThemedText style={{ fontSize: 12, opacity: 0.7 }}>NO₂ AQI</ThemedText>
                          <ThemedText type="title" style={{ color: no2Status.color }}>{aqiData.no2AQI.toFixed(0)}</ThemedText>
                          <ThemedText style={{ fontSize: 10, color: no2Status.color }}>
                            {no2Status.label}{aqiData.dominant === 'NO2' && ' 🔴'}
                          </ThemedText>
                        </View>
                      </>
                    );
                  })()}
                </View>
                <ThemedText style={{ fontSize: 11, opacity: 0.6, marginTop: 4 }}>
                  🔴 indicates dominant pollutant
                </ThemedText>
              </View>
            )}
          </>
        )}
      </ThemedView>

      {/* AQI Gauge */}
      <ThemedView style={styles.section}>
        <ThemedText type="subtitle" style={{ marginBottom: 8 }}>AQI Gauge</ThemedText>
        <Gauge value={latest?.aqi} color={status.color} />
      </ThemedView>

      {/* Historical Data Analysis */}
      <ThemedView style={styles.section}>
        <ThemedText type="subtitle" style={{ marginBottom: 8 }}>Historical Data Analysis</ThemedText>
        <ThemedText style={{ fontSize: 13, opacity: 0.7, marginBottom: 12 }}>
          View detailed historical data with hour/day/week/month filters
        </ThemedText>
        <HistoricalDataAnalysis
          stationId={stationId}
          isDark={isDark}
        />
      </ThemedView>
    </ParallaxScrollView>
  );
}

const styles = StyleSheet.create({
  headerContainer: {
    flex: 1,
    width: '100%',
    justifyContent: 'flex-end',
    padding: 16,
  },
  headerTitle: {
    fontWeight: '600',
  },
  headerSubtitle: {
    fontSize: 14,
    opacity: 0.9,
  },
  headerTime: {
    fontSize: 12,
    opacity: 0.8,
  },
  section: {
    marginBottom: 24,
    gap: 12,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  refreshBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  centerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
  },
  errorBox: {
    backgroundColor: '#c0392b',
    padding: 12,
    borderRadius: 8,
    gap: 8,
  },
  retryBtn: {
    alignSelf: 'flex-start',
    backgroundColor: '#922b21',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 4,
  },
  cardsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  metricCard: {
    width: '47%',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  subIndicesContainer: {
    marginTop: 16,
    gap: 8,
  },
  subIndicesRow: {
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
  },
  subIndexCard: {
    flex: 1,
    borderWidth: 2,
    borderRadius: 8,
    padding: 12,
    alignItems: 'center',
    gap: 4,
  },
});
