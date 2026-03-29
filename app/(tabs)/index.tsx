import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View, ActivityIndicator, Pressable, useColorScheme } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import ParallaxScrollView from '@/components/parallax-scroll-view';
import { Colors } from '@/constants/theme';
import { useRouter } from 'expo-router';

const API_BASE = process.env.EXPO_PUBLIC_API_BASE || 'http://localhost:3000';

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

interface Station {
  stationId: string;
  createdAt: string;
  lastReading: Reading | null;
}

function getAQIStatus(aqi?: number) {
  if (aqi == null || isNaN(aqi)) return { label: 'No Data', color: '#9E9E9E' };
  if (aqi <= 50) return { label: 'Good', color: '#2ecc71' };
  if (aqi <= 100) return { label: 'Moderate', color: '#f1c40f' };
  if (aqi <= 150) return { label: 'Unhealthy (SG)', color: '#e67e22' };
  if (aqi <= 200) return { label: 'Unhealthy', color: '#e74c3c' };
  if (aqi <= 300) return { label: 'Very Unhealthy', color: '#8e44ad' };
  return { label: 'Hazardous', color: '#7f0000' };
}

export default function StationsListScreen() {
  const router = useRouter();
  const [stations, setStations] = useState<Station[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  const fetchStations = useCallback(async (opts: { showLoader?: boolean } = {}) => {
    try {
      if (opts.showLoader) setLoading(true);
      setError(null);
      const response = await fetch(`${API_BASE}/api/stations`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json() as { stations: Station[] };
      setStations(data.stations);
    } catch (e: any) {
      setError(e.message || 'Failed to load stations');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchStations({ showLoader: true });
  }, [fetchStations]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchStations();
  }, [fetchStations]);

  const headerStatus = stations.length > 0 && stations[0].lastReading
    ? getAQIStatus(stations[0].lastReading.aqi)
    : { label: 'Air Quality Monitor', color: '#0a7ea4' };

  return (
    <ParallaxScrollView
      headerBackgroundColor={{ light: headerStatus.color + '20', dark: headerStatus.color + '40' }}
      headerImage={
        <View style={[styles.headerContainer, { backgroundColor: headerStatus.color }]}>
          <ThemedText type="title" style={styles.headerTitle}>Air Quality Stations</ThemedText>
          <ThemedText style={styles.headerSubtitle}>
            {stations.length} station{stations.length !== 1 ? 's' : ''} connected
          </ThemedText>
        </View>
      }
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      {loading && stations.length === 0 ? (
        <View style={styles.centerRow}>
          <ActivityIndicator size="large" />
          <ThemedText style={{ marginTop: 16 }}>Loading stations...</ThemedText>
        </View>
      ) : error ? (
        <View style={styles.errorBox}>
          <ThemedText style={{ color: '#fff' }}>{error}</ThemedText>
          <Pressable onPress={() => fetchStations({ showLoader: true })} style={styles.retryBtn}>
            <ThemedText style={{ color: '#fff' }}>Retry</ThemedText>
          </Pressable>
        </View>
      ) : stations.length === 0 ? (
        <ThemedView style={styles.emptyContainer}>
          <ThemedText type="subtitle">No Stations Yet</ThemedText>
          <ThemedText style={{ textAlign: 'center', marginTop: 8, opacity: 0.7 }}>
            Connect an ESP8266 device to start sending air quality data.
          </ThemedText>
          <ThemedText style={{ textAlign: 'center', marginTop: 4, opacity: 0.5, fontSize: 12 }}>
            POST to {API_BASE}/api/sensor-data
          </ThemedText>
        </ThemedView>
      ) : (
        <ThemedView style={styles.section}>
          <ThemedText type="subtitle" style={{ marginBottom: 12 }}>
            All Stations
          </ThemedText>
          {stations.map((station) => {
            const reading = station.lastReading;
            const status = getAQIStatus(reading?.aqi);
            const isStale = reading
              ? Date.now() - new Date(reading.timestamp).getTime() > 5 * 60 * 1000
              : true;

            return (
              <Pressable
                key={station.stationId}
                onPress={() => router.push(`/station/${encodeURIComponent(station.stationId)}`)}
                style={({ pressed }) => [
                  styles.stationCard,
                  {
                    backgroundColor: isDark ? '#1a1a1a' : '#fff',
                    borderColor: isDark ? '#333' : '#e0e0e0',
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}
              >
                <View style={styles.stationHeader}>
                  <View style={styles.stationInfo}>
                    <View style={styles.stationTitleRow}>
                      <View
                        style={[styles.statusDot, { backgroundColor: isStale ? '#999' : '#28a745' }]}
                      />
                      <ThemedText type="defaultSemiBold" style={styles.stationName}>
                        {station.stationId}
                      </ThemedText>
                    </View>
                    {reading && (
                      <ThemedText style={styles.lastUpdated}>
                        Last updated: {new Date(reading.timestamp).toLocaleTimeString()}
                      </ThemedText>
                    )}
                  </View>
                  <View style={[styles.aqiBadge, { backgroundColor: status.color }]}>
                    <ThemedText style={styles.aqiBadgeText}>
                      {reading ? reading.aqi : '--'}
                    </ThemedText>
                    <ThemedText style={styles.aqiBadgeLabel}>{status.label}</ThemedText>
                  </View>
                </View>

                {reading && (
                  <View style={styles.readingsRow}>
                    <View style={styles.readingItem}>
                      <ThemedText style={styles.readingLabel}>CO₂</ThemedText>
                      <ThemedText style={styles.readingValue}>
                        {reading.co2.toFixed(0)} <ThemedText style={styles.unit}>ppm</ThemedText>
                      </ThemedText>
                    </View>
                    <View style={styles.readingItem}>
                      <ThemedText style={styles.readingLabel}>Temp</ThemedText>
                      <ThemedText style={styles.readingValue}>
                        {reading.temperature.toFixed(1)} <ThemedText style={styles.unit}>°C</ThemedText>
                      </ThemedText>
                    </View>
                    <View style={styles.readingItem}>
                      <ThemedText style={styles.readingLabel}>Humidity</ThemedText>
                      <ThemedText style={styles.readingValue}>
                        {reading.humidity.toFixed(1)} <ThemedText style={styles.unit}>%</ThemedText>
                      </ThemedText>
                    </View>
                  </View>
                )}
              </Pressable>
            );
          })}
        </ThemedView>
      )}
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
    fontSize: 12,
    opacity: 0.9,
  },
  section: {
    marginBottom: 24,
    gap: 12,
  },
  centerRow: {
    alignItems: 'center',
    marginTop: 40,
  },
  errorBox: {
    backgroundColor: '#c0392b',
    padding: 16,
    borderRadius: 8,
    gap: 8,
    alignItems: 'center',
  },
  retryBtn: {
    backgroundColor: '#922b21',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 6,
  },
  emptyContainer: {
    alignItems: 'center',
    padding: 40,
  },
  stationCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  stationHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  stationInfo: {
    flex: 1,
    marginRight: 12,
  },
  stationTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  stationName: {
    fontSize: 16,
  },
  lastUpdated: {
    fontSize: 12,
    opacity: 0.5,
  },
  aqiBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    alignItems: 'center',
    minWidth: 60,
  },
  aqiBadgeText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 20,
  },
  aqiBadgeLabel: {
    color: '#fff',
    fontSize: 9,
    fontWeight: '600',
  },
  readingsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  readingItem: {
    flex: 1,
    alignItems: 'center',
  },
  readingLabel: {
    fontSize: 11,
    opacity: 0.5,
    marginBottom: 2,
  },
  readingValue: {
    fontSize: 15,
    fontWeight: '600',
  },
  unit: {
    fontSize: 11,
    opacity: 0.7,
    fontWeight: 'normal',
  },
});
