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
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../context/AuthContext";
import { COLORS } from "../theme/colors";
import { SnoozeItem, SystemHealthResponse } from "../types/netra";

function formatUptime(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins}m ${seconds % 60}s`;
}

function MeterBar({ label, percent, detail, color }: { label: string; percent: number; detail: string; color: string }) {
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <View style={styles.meterRow}>
      <View style={styles.meterHead}>
        <Text style={styles.meterLabel}>{label}</Text>
        <Text style={styles.meterDetail}>{detail}</Text>
      </View>
      <View style={styles.meterTrack}>
        <View style={[styles.meterFill, { width: `${clamped}%`, backgroundColor: color }]} />
      </View>
    </View>
  );
}

export function OverviewScreen() {
  const { api, wsConnected, unackCount, refreshUnackCount } = useAuth();
  const [health, setHealth] = useState<SystemHealthResponse | null>(null);
  const [securityMode, setSecurityMode] = useState<string>("away");
  const [snoozes, setSnoozes] = useState<SnoozeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setError(null);
      const [h, modeRes, snoozeRes] = await Promise.all([
        api.getSystemHealth(),
        api.getSecurityMode().catch(() => ({ security_mode: "away" })),
        api.getSnoozes().catch(() => ({ snoozes: [] })),
      ]);
      setHealth(h);
      setSecurityMode(modeRes.security_mode || "away");
      setSnoozes(snoozeRes.snoozes || []);
      await refreshUnackCount();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load system status");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [api, refreshUnackCount]);

  useEffect(() => {
    loadData();
    const id = setInterval(loadData, 10000);
    return () => clearInterval(id);
  }, [loadData]);

  const handleModeChange = async (nextMode: string) => {
    try {
      const res = await api.setSecurityMode(nextMode);
      setSecurityMode(res.security_mode || nextMode);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to switch security mode");
    }
  };

  const handleToggleSnooze = async () => {
    try {
      if (snoozes.length > 0) {
        await api.clearSnoozes();
      } else {
        await api.snoozeAll(30);
      }
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update snooze");
    }
  };

  if (loading && !health) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.brandCyan} />
        <Text style={styles.loadingText}>Connecting to Netra device...</Text>
      </View>
    );
  }

  const onlineCams = health
    ? Object.values(health.camera_status || {}).filter((c) => c.connected).length
    : 0;
  const totalCams = health?.cameras_enabled ?? 0;
  const thermalWarning = Boolean(health?.metrics?.thermal_throttling);

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            loadData();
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

      {thermalWarning && (
        <View style={styles.warnBanner}>
          <Ionicons name="thermometer" size={18} color={COLORS.amber} />
          <Text style={styles.warnText}>
            Thermal alert: CPU at {health?.metrics?.cpu_temp || "high temperature"}. Check Pi
            cooling.
          </Text>
        </View>
      )}

      <View style={styles.deviceCard}>
        <View style={styles.deviceTop}>
          <View>
            <Text style={styles.siteName}>{health?.site_name || "Netra Edge Server"}</Text>
            <Text style={styles.deviceMeta}>
              {health?.device_id || "EDGE"} · {health?.hailo?.active ? "Hailo NPU" : "CPU / OpenVINO"}
            </Text>
          </View>
          <View style={[styles.pill, { backgroundColor: wsConnected ? COLORS.emeraldBg : COLORS.amberBg }]}>
            <View
              style={[
                styles.dot,
                { backgroundColor: wsConnected ? COLORS.brandEmerald : COLORS.amber },
              ]}
            />
            <Text
              style={[
                styles.pillText,
                { color: wsConnected ? COLORS.brandEmerald : COLORS.amber },
              ]}
            >
              {wsConnected ? "Live WS" : "Polling"}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.kpiGrid}>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Cameras Online</Text>
          <Text style={styles.kpiValue}>
            {onlineCams} / {totalCams}
          </Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Events Today</Text>
          <Text style={[styles.kpiValue, { color: COLORS.brandCyan }]}>
            {health?.events_today ?? 0}
          </Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Unacknowledged</Text>
          <Text style={[styles.kpiValue, { color: unackCount > 0 ? COLORS.coral : COLORS.brandEmerald }]}>
            {unackCount}
          </Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Uptime</Text>
          <Text style={styles.kpiValue}>
            {health ? formatUptime(health.uptime_seconds) : "--"}
          </Text>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Security Mode & Alerts</Text>
        <View style={styles.modeRow}>
          {["away", "home", "night"].map((mode) => {
            const active = securityMode === mode;
            return (
              <Pressable
                key={mode}
                style={[styles.modeBtn, active && styles.modeBtnActive]}
                onPress={() => handleModeChange(mode)}
              >
                <Text style={[styles.modeBtnText, active && styles.modeBtnTextActive]}>
                  {mode.toUpperCase()}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Pressable
          style={[styles.snoozeBtn, snoozes.length > 0 && styles.snoozeBtnActive]}
          onPress={handleToggleSnooze}
        >
          <Ionicons
            name={snoozes.length > 0 ? "notifications" : "notifications-off"}
            size={16}
            color={snoozes.length > 0 ? COLORS.amber : COLORS.textPrimary}
          />
          <Text style={styles.snoozeText}>
            {snoozes.length > 0 ? "Alerts Snoozed — Tap to Resume" : "Snooze All Alerts (30 min)"}
          </Text>
        </Pressable>
      </View>

      {health && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Edge Device Resources</Text>
          <MeterBar
            label="CPU"
            percent={health.metrics.cpu_percent}
            detail={`${health.metrics.cpu_percent.toFixed(0)}%${health.metrics.cpu_temp ? ` · ${health.metrics.cpu_temp}` : ""}`}
            color={thermalWarning ? COLORS.coral : COLORS.brandCyan}
          />
          <MeterBar
            label="Memory"
            percent={health.metrics.memory_percent}
            detail={`${health.metrics.memory_used_mb} / ${health.metrics.memory_total_mb} MB (${health.metrics.memory_percent.toFixed(0)}%)`}
            color={COLORS.brandBlue}
          />
          <MeterBar
            label="Disk"
            percent={health.metrics.disk_percent}
            detail={`${health.metrics.disk_used_gb.toFixed(1)} / ${health.metrics.disk_total_gb.toFixed(1)} GB (${health.metrics.disk_percent.toFixed(0)}%)`}
            color={COLORS.brandEmerald}
          />
        </View>
      )}

      {health && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>
            Active AI Pipeline ({health.selected_models.length} selected)
          </Text>
          <View style={styles.modelTags}>
            {health.selected_models.map((id) => {
              const runtime = health.models?.[id];
              const ok = !runtime?.error;
              return (
                <View key={id} style={[styles.modelTag, !ok && styles.modelTagErr]}>
                  <Text style={styles.modelTagText}>
                    {id.replace(/_/g, " ")}
                    {runtime?.fps_last_minute ? ` · ${runtime.fps_last_minute.toFixed(1)} fps` : ""}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bgPrimary },
  content: { padding: 16, gap: 14, paddingBottom: 28 },
  center: {
    flex: 1,
    backgroundColor: COLORS.bgPrimary,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  loadingText: { color: COLORS.textSecondary, fontSize: 14 },
  errorBanner: {
    backgroundColor: COLORS.dangerBg,
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.coral,
  },
  errorText: { color: COLORS.coral, fontSize: 13, fontWeight: "600" },
  warnBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: COLORS.amberBg,
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.amber,
  },
  warnText: { color: COLORS.amber, fontSize: 12, fontWeight: "600", flex: 1 },
  deviceCard: {
    backgroundColor: COLORS.bgSecondary,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  deviceTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  siteName: { color: COLORS.textPrimary, fontSize: 17, fontWeight: "700" },
  deviceMeta: { color: COLORS.textSecondary, fontSize: 12, marginTop: 4 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  pillText: { fontSize: 12, fontWeight: "700" },
  kpiGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  kpiCard: {
    width: "48.4%",
    backgroundColor: COLORS.bgCard,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  kpiLabel: { color: COLORS.textMuted, fontSize: 11, fontWeight: "600", textTransform: "uppercase" },
  kpiValue: { color: COLORS.textPrimary, fontSize: 22, fontWeight: "800", marginTop: 6 },
  card: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 12,
  },
  cardTitle: { color: COLORS.textPrimary, fontSize: 15, fontWeight: "700" },
  modeRow: { flexDirection: "row", gap: 8 },
  modeBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: COLORS.bgInput,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
  },
  modeBtnActive: {
    backgroundColor: COLORS.cyanBg,
    borderColor: COLORS.brandCyan,
  },
  modeBtnText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: "700" },
  modeBtnTextActive: { color: COLORS.brandCyan },
  snoozeBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: COLORS.bgCardElevated,
    borderWidth: 1,
    borderColor: COLORS.borderBright,
  },
  snoozeBtnActive: {
    backgroundColor: COLORS.amberBg,
    borderColor: COLORS.amber,
  },
  snoozeText: { color: COLORS.textPrimary, fontSize: 13, fontWeight: "600" },
  meterRow: { gap: 6 },
  meterHead: { flexDirection: "row", justifyContent: "space-between" },
  meterLabel: { color: COLORS.textSecondary, fontSize: 12, fontWeight: "600" },
  meterDetail: { color: COLORS.textPrimary, fontSize: 12, fontWeight: "600" },
  meterTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.bgInput,
    overflow: "hidden",
  },
  meterFill: { height: "100%", borderRadius: 4 },
  modelTags: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  modelTag: {
    backgroundColor: COLORS.bgInput,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.borderBright,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  modelTagErr: { borderColor: COLORS.coral, backgroundColor: COLORS.dangerBg },
  modelTagText: { color: COLORS.textPrimary, fontSize: 12, textTransform: "capitalize" },
});
