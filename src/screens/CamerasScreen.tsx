import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LiveCameraCard } from "../components/LiveCameraCard";
import { useAuth } from "../context/AuthContext";
import { COLORS } from "../theme/colors";
import { CameraConfigItem, CameraHealthEntry } from "../types/netra";

const REFRESH_OPTIONS = [
  { label: "1s", ms: 1000 },
  { label: "2s", ms: 2000 },
  { label: "5s", ms: 5000 },
];

export function CamerasScreen() {
  const { api } = useAuth();
  const [cameras, setCameras] = useState<CameraConfigItem[]>([]);
  const [camHealth, setCamHealth] = useState<Record<string, CameraHealthEntry>>({});
  const [refreshMs, setRefreshMs] = useState(2000);
  const [pausedAll, setPausedAll] = useState(false);
  const [selected, setSelected] = useState<CameraConfigItem | null>(null);
  const [modalFrameUri, setModalFrameUri] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadCameras = useCallback(async () => {
    try {
      setError(null);
      const [cams, health] = await Promise.all([api.getCameras(), api.getSystemHealth()]);
      setCameras(cams);
      setCamHealth(health.camera_status || {});
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load cameras");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [api]);

  useEffect(() => {
    loadCameras();
  }, [loadCameras]);

  useEffect(() => {
    if (!selected) {
      setModalFrameUri(null);
      return;
    }
    let cancelled = false;
    let controller: AbortController | null = null;
    (async () => {
      while (!cancelled) {
        controller = new AbortController();
        try {
          const uri = await api.fetchCameraFrameDataUri(selected.id, true, controller.signal);
          if (!cancelled) setModalFrameUri(uri);
        } catch {
          // Retry on next tick
        }
        await new Promise((r) => setTimeout(r, 1000));
      }
    })();
    return () => {
      cancelled = true;
      controller?.abort();
    };
  }, [api, selected]);

  if (loading && cameras.length === 0) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.brandCyan} />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <View style={styles.toolbar}>
        <View style={styles.rateGroup}>
          {REFRESH_OPTIONS.map((opt) => (
            <Pressable
              key={opt.label}
              style={[styles.rateBtn, refreshMs === opt.ms && styles.rateBtnActive]}
              onPress={() => setRefreshMs(opt.ms)}
            >
              <Text style={[styles.rateText, refreshMs === opt.ms && styles.rateTextActive]}>
                {opt.label}
              </Text>
            </Pressable>
          ))}
        </View>
        <Pressable
          style={[styles.pauseAllBtn, pausedAll && styles.pauseAllBtnActive]}
          onPress={() => setPausedAll((p) => !p)}
        >
          <Ionicons name={pausedAll ? "play" : "pause"} size={14} color={COLORS.textPrimary} />
          <Text style={styles.pauseAllText}>{pausedAll ? "Resume All" : "Pause All"}</Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadCameras();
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

        {cameras.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>No cameras configured on this Netra device.</Text>
          </View>
        ) : (
          cameras.map((cam) => (
            <LiveCameraCard
              key={cam.id}
              camera={cam}
              health={camHealth[cam.id]}
              refreshMs={refreshMs}
              paused={pausedAll}
              onPress={() => setSelected(cam)}
            />
          ))
        )}
      </ScrollView>

      <Modal visible={Boolean(selected)} animationType="slide" onRequestClose={() => setSelected(null)}>
        {selected && (
          <View style={styles.modalRoot}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>
                  {selected.name || selected.id} ({selected.id})
                </Text>
                <Text style={styles.modalSub}>{selected.rtsp_url}</Text>
              </View>
              <Pressable style={styles.closeBtn} onPress={() => setSelected(null)}>
                <Ionicons name="close" size={22} color={COLORS.textPrimary} />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={styles.modalBody}>
              <View style={styles.modalImageWrap}>
                {modalFrameUri ? (
                  <Image
                    source={{ uri: modalFrameUri }}
                    style={styles.modalImage}
                    resizeMode="contain"
                    fadeDuration={0}
                  />
                ) : (
                  <View style={styles.center}>
                    <ActivityIndicator color={COLORS.brandCyan} />
                  </View>
                )}
              </View>

              <View style={styles.detailCard}>
                <Text style={styles.detailHeading}>Pipeline Telemetry</Text>
                <Text style={styles.detailLine}>
                  Status: {camHealth[selected.id]?.connected ? "Online" : "Offline"}
                </Text>
                <Text style={styles.detailLine}>
                  Capture FPS: {(camHealth[selected.id]?.capture_fps_10s ?? 0).toFixed(1)} · AI FPS:{" "}
                  {(camHealth[selected.id]?.ai_submission_fps_10s ?? 0).toFixed(1)}
                </Text>
                <Text style={styles.detailLine}>
                  Frames Captured: {camHealth[selected.id]?.frames_captured ?? selected.frames_captured} ·
                  Reconnects: {camHealth[selected.id]?.reconnects ?? 0}
                </Text>
              </View>

              <View style={styles.detailCard}>
                <Text style={styles.detailHeading}>Enabled AI Models</Text>
                <View style={styles.tagWrap}>
                  {(selected.selected_model_ids || selected.model_ids || []).map((m) => (
                    <View key={m} style={styles.tag}>
                      <Text style={styles.tagText}>{m.replace(/_/g, " ")}</Text>
                    </View>
                  ))}
                </View>
              </View>
            </ScrollView>
          </View>
        )}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bgPrimary },
  center: { flex: 1, backgroundColor: COLORS.bgPrimary, alignItems: "center", justifyContent: "center" },
  toolbar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: COLORS.bgSecondary,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  rateGroup: { flexDirection: "row", gap: 6 },
  rateBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: COLORS.bgInput,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  rateBtnActive: { backgroundColor: COLORS.cyanBg, borderColor: COLORS.brandCyan },
  rateText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: "700" },
  rateTextActive: { color: COLORS.brandCyan },
  pauseAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: COLORS.bgCardElevated,
  },
  pauseAllBtnActive: { backgroundColor: COLORS.amberBg, borderWidth: 1, borderColor: COLORS.amber },
  pauseAllText: { color: COLORS.textPrimary, fontSize: 12, fontWeight: "700" },
  list: { padding: 16, paddingBottom: 28 },
  errorBanner: {
    backgroundColor: COLORS.dangerBg,
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.coral,
    marginBottom: 12,
  },
  errorText: { color: COLORS.coral, fontSize: 13 },
  emptyBox: { padding: 32, alignItems: "center" },
  emptyText: { color: COLORS.textSecondary, fontSize: 14 },
  modalRoot: { flex: 1, backgroundColor: COLORS.bgPrimary },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 48,
    paddingBottom: 14,
    backgroundColor: COLORS.bgSecondary,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  modalTitle: { color: COLORS.textPrimary, fontSize: 16, fontWeight: "700" },
  modalSub: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.bgCardElevated,
    alignItems: "center",
    justifyContent: "center",
  },
  modalBody: { padding: 16, gap: 14 },
  modalImageWrap: {
    width: "100%",
    aspectRatio: 16 / 9,
    backgroundColor: "#050b14",
    borderRadius: 12,
    overflow: "hidden",
  },
  modalImage: { width: "100%", height: "100%" },
  detailCard: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 6,
  },
  detailHeading: { color: COLORS.textPrimary, fontSize: 14, fontWeight: "700", marginBottom: 4 },
  detailLine: { color: COLORS.textSecondary, fontSize: 13 },
  tagWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tag: {
    backgroundColor: COLORS.bgInput,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: COLORS.borderBright,
  },
  tagText: { color: COLORS.textPrimary, fontSize: 12, textTransform: "capitalize" },
});
