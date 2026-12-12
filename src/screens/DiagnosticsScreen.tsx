import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useAuth } from "../context/AuthContext";
import { COLORS } from "../theme/colors";
import { LiveDiagnosticsResponse } from "../types/netra";

function formatUptime(seconds?: number): string {
  if (typeof seconds !== "number" || seconds < 0) return "--";
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
}

export function DiagnosticsScreen() {
  const { api, signOut } = useAuth();
  const [diag, setDiag] = useState<LiveDiagnosticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDiag = useCallback(async () => {
    try {
      setError(null);
      const data = await api.getLiveDiagnostics(60);
      setDiag(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load system status");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [api]);

  useEffect(() => {
    loadDiag();
  }, [loadDiag]);

  if (loading && !diag) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.brandCyan} />
      </View>
    );
  }

  const onlineCameras = diag?.health?.camera_status
    ? Object.values(diag.health.camera_status).filter((c) => c.connected).length
    : 0;
  const totalCameras = diag?.health?.cameras_enabled ?? 0;

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            loadDiag();
          }}
          tintColor={COLORS.brandCyan}
        />
      }
    >
      {error && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.title}>System Status</Text>
        <Text style={styles.line}>
          Service: {diag?.health?.status === "healthy" ? "Online" : diag ? "Check Status" : "--"}
        </Text>
        <Text style={styles.line}>
          AI Engine: {diag?.health?.ai_worker_alive ? "Running" : diag ? "Stopped" : "--"}
        </Text>
        <Text style={styles.line}>
          Active Cameras: {diag ? `${onlineCameras} / ${totalCameras}` : "--"}
        </Text>
        <Text style={styles.line}>
          Uptime: {formatUptime(diag?.health?.uptime_seconds ?? diag?.system?.uptime_seconds)}
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Activity Summary</Text>
        <Text style={styles.line}>Events stored: {diag?.db?.counts?.events ?? "--"}</Text>
        <Text style={styles.line}>Detections stored: {diag?.db?.counts?.detections ?? "--"}</Text>
        <Text style={styles.line}>Known people: {diag?.db?.counts?.known_people ?? "--"}</Text>
      </View>

      <Pressable style={styles.logoutBtn} onPress={signOut}>
        <Text style={styles.logoutText}>Sign Out</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bgPrimary },
  center: { flex: 1, backgroundColor: COLORS.bgPrimary, alignItems: "center", justifyContent: "center" },
  content: { padding: 16, gap: 14, paddingBottom: 28 },
  errorBanner: {
    backgroundColor: COLORS.dangerBg,
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.coral,
  },
  errorText: { color: COLORS.coral, fontSize: 12 },
  card: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 6,
  },
  title: { color: COLORS.textPrimary, fontSize: 15, fontWeight: "700", marginBottom: 4 },
  line: { color: COLORS.textSecondary, fontSize: 13 },
  logoutBtn: {
    marginTop: 6,
    backgroundColor: COLORS.dangerBg,
    borderWidth: 1,
    borderColor: COLORS.coral,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  logoutText: { color: COLORS.coral, fontSize: 14, fontWeight: "700" },
});
