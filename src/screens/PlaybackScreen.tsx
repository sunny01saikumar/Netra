import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../context/AuthContext";
import { COLORS } from "../theme/colors";
import { NvrCameraItem, NvrRecordingsResponse } from "../types/netra";

function dateFromDaysAgo(daysAgo: number): string {
  const d = new Date(Date.now() - daysAgo * 86400000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function shiftDate(dateStr: string, deltaDays: number): string {
  const parts = dateStr.split("-").map((v) => Number(v));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return dateFromDaysAgo(0);
  }
  const dt = new Date(parts[0], parts[1] - 1, parts[2] + deltaDays);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const day = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${rem}s`;
  return `${rem}s`;
}

const TIME_WINDOWS = [
  { id: "full", label: "Full Day (24h)", start: "00:00", end: "23:59" },
  { id: "q1", label: "00-06", start: "00:00", end: "06:00" },
  { id: "q2", label: "06-12", start: "06:00", end: "12:00" },
  { id: "q3", label: "12-18", start: "12:00", end: "18:00" },
  { id: "q4", label: "18-24", start: "18:00", end: "23:59" },
];

export function PlaybackScreen() {
  const { api } = useAuth();
  const [cameras, setCameras] = useState<NvrCameraItem[]>([]);
  const [selectedCamId, setSelectedCamId] = useState<string>("CAM02");
  const [recordings, setRecordings] = useState<NvrRecordingsResponse | null>(null);
  const [dateStr, setDateStr] = useState<string>(() => dateFromDaysAgo(0));
  const [startTime, setStartTime] = useState<string>("00:00");
  const [endTime, setEndTime] = useState<string>("23:59");
  const [loadingList, setLoadingList] = useState<boolean>(true);
  const [loadingRec, setLoadingRec] = useState<boolean>(false);
  const [downloadingKey, setDownloadingKey] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  const selectedCam = useMemo(
    () => cameras.find((c) => c.camera_id === selectedCamId) || null,
    [cameras, selectedCamId]
  );

  const searchRecordings = useCallback(
    async (camItem: NvrCameraItem | null, dt: string, st: string, et: string) => {
      if (!camItem || !camItem.mapped) {
        setRecordings(null);
        return;
      }
      setLoadingRec(true);
      setError(null);
      try {
        const res = await api.getNvrRecordingsByCamera(
          camItem.camera_id,
          dt,
          st || "00:00",
          et || "23:59"
        );
        setRecordings(res);
      } catch (err) {
        setRecordings(null);
        setError(err instanceof Error ? err.message : "Failed to load camera recordings");
      } finally {
        setLoadingRec(false);
      }
    },
    [api]
  );

  const loadInitial = useCallback(async () => {
    setLoadingList(true);
    setError(null);
    try {
      const data = await api.getNvrCameras();
      const list = data.cameras || [];
      setCameras(list);
      const preferred =
        list.find((c) => c.camera_id === selectedCamId && c.mapped) ||
        list.find((c) => c.camera_id === "CAM02" && c.mapped) ||
        list.find((c) => c.mapped) ||
        list[0] ||
        null;
      if (preferred) {
        setSelectedCamId(preferred.camera_id);
        await searchRecordings(preferred, dateStr, startTime, endTime);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load cameras");
    } finally {
      setLoadingList(false);
    }
  }, [api, dateStr, endTime, searchRecordings, selectedCamId, startTime]);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadInitial();
    setRefreshing(false);
  }, [loadInitial]);

  const handleSelectCamera = (cam: NvrCameraItem) => {
    setSelectedCamId(cam.camera_id);
    setNotice(null);
    setError(null);
    searchRecordings(cam, dateStr, startTime, endTime);
  };

  const handleSelectDate = (nextDate: string) => {
    setDateStr(nextDate);
    searchRecordings(selectedCam, nextDate, startTime, endTime);
  };

  const handleSelectWindow = (st: string, et: string) => {
    setStartTime(st);
    setEndTime(et);
    searchRecordings(selectedCam, dateStr, st, et);
  };

  const startDownload = async (
    mode: "full_day" | "range" | "segment",
    extra: { playback_uri?: string; segment_index?: number } = {},
    key = "bulk"
  ) => {
    if (!selectedCam || !selectedCam.mapped) return;
    setDownloadingKey(key);
    setError(null);
    setNotice(null);
    try {
      const isFull = startTime === "00:00" && (endTime === "23:59" || endTime === "23:59:59");
      const effMode = mode === "segment" ? "segment" : isFull ? "full_day" : "range";
      const ticket = await api.createNvrDownloadTicket({
        camera_id: selectedCam.camera_id,
        date: dateStr,
        mode: effMode,
        start_time: startTime,
        end_time: endTime,
        ...extra,
      });
      const fullUrl = `${api.getBaseUrl()}${ticket.download_url}`;
      await Linking.openURL(fullUrl);
      const msg = `${ticket.filename} (${ticket.estimated_size_human}) opened in Downloader for ${selectedCam.camera_id} only.`;
      setNotice(msg);
      Alert.alert("Download Started", msg);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start camera download");
    } finally {
      setDownloadingKey("");
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.brandCyan} />}
    >
      {/* Status Header */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Camera Playback Download</Text>
            <Text style={styles.subtitle}>
              {loadingList
                ? "Loading mapped cameras..."
                : selectedCam?.mapped
                  ? `${selectedCam.camera_id} (${selectedCam.camera_name}) • ${selectedCam.nvr_name || "NVR"} CH ${String(selectedCam.nvr_channel || 1).padStart(2, "0")}`
                  : selectedCam
                    ? `${selectedCam.camera_id} is not mapped to an NVR yet`
                    : "Select a camera"}
            </Text>
          </View>
          <View
            style={[
              styles.pill,
              {
                backgroundColor: selectedCam?.nvr_connected
                  ? COLORS.emeraldBg
                  : selectedCam?.mapped
                    ? COLORS.dangerBg
                    : COLORS.amberBg,
              },
            ]}
          >
            <Text
              style={[
                styles.pillText,
                {
                  color: selectedCam?.nvr_connected
                    ? COLORS.brandEmerald
                    : selectedCam?.mapped
                      ? COLORS.coral
                      : COLORS.amber,
                },
              ]}
            >
              {loadingList
                ? "SYNC"
                : selectedCam?.nvr_connected
                  ? "NVR ONLINE"
                  : selectedCam?.mapped
                    ? "OFFLINE"
                    : "UNMAPPED"}
            </Text>
          </View>
        </View>

        {selectedCam?.nvr_connected && selectedCam.nvr_storage && (
          <View style={styles.storageWrap}>
            <View style={styles.rowBetween}>
              <Text style={styles.metaText}>{selectedCam.nvr_model || "NVR"} Storage</Text>
              <Text style={styles.metaText}>
                {selectedCam.nvr_storage.free_human} free / {selectedCam.nvr_storage.total_human}
              </Text>
            </View>
            <View style={styles.barBg}>
              <View
                style={[
                  styles.barFill,
                  { width: `${Math.min(100, selectedCam.nvr_storage.used_percent || 0)}%` },
                ]}
              />
            </View>
          </View>
        )}
      </View>

      {error && (
        <View style={[styles.banner, { borderColor: COLORS.coral, backgroundColor: COLORS.dangerBg }]}>
          <Text style={{ color: COLORS.coral, fontSize: 12, fontWeight: "600" }}>{error}</Text>
        </View>
      )}
      {notice && (
        <View style={[styles.banner, { borderColor: COLORS.brandEmerald, backgroundColor: COLORS.emeraldBg }]}>
          <Text style={{ color: COLORS.brandEmerald, fontSize: 12, fontWeight: "600" }}>{notice}</Text>
        </View>
      )}

      {/* 1. Select Camera */}
      <Text style={styles.sectionLabel}>1. SELECT CAMERA</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
        {cameras.map((cam) => {
          const active = cam.camera_id === selectedCamId;
          const dotColor = !cam.mapped
            ? COLORS.amber
            : cam.nvr_connected && cam.nvr_channel_online
              ? COLORS.brandEmerald
              : COLORS.textMuted;
          return (
            <Pressable
              key={cam.camera_id}
              onPress={() => handleSelectCamera(cam)}
              style={[styles.channelChip, active && styles.channelChipActive]}
            >
              <View style={[styles.dot, { backgroundColor: dotColor }]} />
              <View>
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {cam.camera_id} • {cam.camera_name}
                </Text>
                <Text style={{ color: COLORS.textMuted, fontSize: 10 }}>
                  {cam.mapped
                    ? `${cam.nvr_name || "NVR"} CH ${String(cam.nvr_channel).padStart(2, "0")}`
                    : "Not mapped yet"}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Unmapped guidance */}
      {selectedCam && !selectedCam.mapped ? (
        <View style={styles.card}>
          <Text style={styles.title}>{selectedCam.camera_id} Has No NVR Linked Yet</Text>
          <Text style={[styles.metaText, { marginTop: 6, lineHeight: 18 }]}>
            Open the Web Dashboard → NVR Playback → Manage NVRs & Mapping to link {selectedCam.camera_id} to its NVR IP and channel number.
          </Text>
        </View>
      ) : (
        <>
          {/* 2. Date & Time Range */}
          <Text style={styles.sectionLabel}>2. DATE & TIME WINDOW FOR {selectedCamId}</Text>
          <View style={styles.card}>
            <View style={styles.chipRow}>
              {[
                { label: "Today", days: 0 },
                { label: "Yesterday", days: 1 },
                { label: "2 Days Ago", days: 2 },
              ].map((d) => {
                const val = dateFromDaysAgo(d.days);
                const active = dateStr === val;
                return (
                  <Pressable
                    key={d.label}
                    onPress={() => handleSelectDate(val)}
                    style={[styles.smallChip, active && styles.smallChipActive]}
                  >
                    <Text style={[styles.smallChipText, active && styles.chipTextActive]}>{d.label}</Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.dateStepper}>
              <Pressable style={styles.stepBtn} onPress={() => handleSelectDate(shiftDate(dateStr, -1))}>
                <Ionicons name="chevron-back" size={18} color={COLORS.textPrimary} />
              </Pressable>
              <Text style={styles.dateValue}>{dateStr}</Text>
              <Pressable style={styles.stepBtn} onPress={() => handleSelectDate(shiftDate(dateStr, 1))}>
                <Ionicons name="chevron-forward" size={18} color={COLORS.textPrimary} />
              </Pressable>
            </View>

            <View style={[styles.chipRow, { marginTop: 10 }]}>
              {TIME_WINDOWS.map((w) => {
                const active = startTime === w.start && endTime === w.end;
                return (
                  <Pressable
                    key={w.id}
                    onPress={() => handleSelectWindow(w.start, w.end)}
                    style={[styles.smallChip, active && styles.smallChipActive]}
                  >
                    <Text style={[styles.smallChipText, active && styles.chipTextActive]}>{w.label}</Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.timeInputRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.inputLabel}>Start (HH:MM)</Text>
                <TextInput
                  style={styles.input}
                  value={startTime}
                  onChangeText={setStartTime}
                  placeholder="00:00"
                  placeholderTextColor={COLORS.textMuted}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.inputLabel}>End (HH:MM)</Text>
                <TextInput
                  style={styles.input}
                  value={endTime}
                  onChangeText={setEndTime}
                  placeholder="23:59"
                  placeholderTextColor={COLORS.textMuted}
                />
              </View>
              <Pressable
                style={styles.searchBtn}
                onPress={() => searchRecordings(selectedCam, dateStr, startTime, endTime)}
              >
                <Ionicons name="search" size={16} color={COLORS.navyDeep} />
                <Text style={styles.searchBtnText}>Search</Text>
              </Pressable>
            </View>
          </View>

          {/* 3. Coverage & Single-Camera Download */}
          <Text style={styles.sectionLabel}>3. {selectedCamId} ONLY — 24H COVERAGE & DOWNLOAD</Text>
          <View style={styles.card}>
            <Text style={styles.metaText}>
              {loadingRec
                ? `Scanning ${selectedCamId} recordings...`
                : recordings
                  ? `${selectedCamId}: ${recordings.segment_count} segment${recordings.segment_count === 1 ? "" : "s"} • ${formatDuration(recordings.total_duration_seconds)} • ${recordings.total_size_human}`
                  : `Tap Search to view ${selectedCamId} recordings.`}
            </Text>

            <View style={styles.hoursGrid}>
              {Array.from({ length: 24 }, (_, hr) => {
                const b = recordings?.hourly_summary?.find((h) => h.hour === hr);
                const hasRec = Boolean(b?.has_recording);
                const hh = String(hr).padStart(2, "0");
                return (
                  <Pressable
                    key={hr}
                    onPress={() => handleSelectWindow(`${hh}:00`, `${hh}:59`)}
                    style={[styles.hourBox, hasRec && styles.hourBoxActive]}
                  >
                    <Text style={[styles.hourText, hasRec && { color: COLORS.textPrimary }]}>{hh}</Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              style={[
                styles.primaryBtn,
                (!recordings || recordings.segment_count === 0 || !!downloadingKey) && styles.btnDisabled,
              ]}
              disabled={!recordings || recordings.segment_count === 0 || !!downloadingKey}
              onPress={() => startDownload("full_day", {}, "bulk")}
            >
              {downloadingKey === "bulk" ? (
                <ActivityIndicator color={COLORS.navyDeep} />
              ) : (
                <>
                  <Ionicons name="cloud-download-outline" size={18} color={COLORS.navyDeep} />
                  <Text style={styles.primaryBtnText}>
                    Download {selectedCamId} Only — {startTime === "00:00" && endTime === "23:59" ? "Full Day" : "Range"} MP4 (
                    {recordings?.total_size_human || "0 B"})
                  </Text>
                </>
              )}
            </Pressable>
          </View>

          {/* Segment List */}
          <Text style={styles.sectionLabel}>{selectedCamId} SEGMENTS</Text>
          {loadingRec ? (
            <View style={styles.centerBox}>
              <ActivityIndicator color={COLORS.brandCyan} />
            </View>
          ) : !recordings || recordings.segments.length === 0 ? (
            <View style={styles.card}>
              <Text style={styles.metaText}>
                No recordings stored on the NVR for {selectedCamId} on {dateStr} ({startTime} - {endTime}).
                {selectedCamId === "CAM01"
                  ? " Check that recording schedule is enabled for CAM01 on the NVR, or try Dec 14."
                  : ""}
              </Text>
            </View>
          ) : (
            recordings.segments.map((seg) => {
              const rKey = `seg-${seg.index}`;
              return (
                <View key={seg.playback_uri} style={styles.segCard}>
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.segTitle}>
                        {selectedCamId} #{seg.index} • {seg.start_clock} → {seg.end_clock}
                      </Text>
                      <Text style={styles.metaText}>
                        {dateStr} • {formatDuration(seg.duration_seconds)} • {seg.size_human}
                      </Text>
                    </View>
                    <Pressable
                      style={styles.segDlBtn}
                      disabled={!!downloadingKey}
                      onPress={() =>
                        startDownload(
                          "segment",
                          { playback_uri: seg.playback_uri, segment_index: seg.index },
                          rKey
                        )
                      }
                    >
                      <Ionicons name="download-outline" size={15} color={COLORS.brandCyan} />
                      <Text style={styles.segDlText}>
                        {downloadingKey === rKey ? "..." : `${selectedCamId} MP4`}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              );
            })
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgPrimary },
  content: { padding: 14, paddingBottom: 32, gap: 10 },
  card: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
  },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  title: { color: COLORS.textPrimary, fontSize: 16, fontWeight: "800" },
  subtitle: { color: COLORS.textSecondary, fontSize: 12, marginTop: 2 },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  pillText: { fontSize: 11, fontWeight: "800" },
  storageWrap: { marginTop: 12, gap: 6 },
  metaText: { color: COLORS.textSecondary, fontSize: 12 },
  barBg: { height: 6, borderRadius: 999, backgroundColor: COLORS.bgInput, overflow: "hidden" },
  barFill: { height: "100%", backgroundColor: COLORS.brandCyan },
  banner: { padding: 12, borderRadius: 10, borderWidth: 1 },
  sectionLabel: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1,
    marginTop: 4,
  },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  channelChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  channelChipActive: {
    borderColor: COLORS.brandCyan,
    backgroundColor: COLORS.cyanBg,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  chipText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: "700" },
  chipTextActive: { color: COLORS.brandCyan },
  smallChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: COLORS.bgInput,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  smallChipActive: { borderColor: COLORS.brandCyan, backgroundColor: COLORS.cyanBg },
  smallChipText: { color: COLORS.textSecondary, fontSize: 11, fontWeight: "700" },
  dateStepper: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: COLORS.bgInput,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  stepBtn: { padding: 6 },
  dateValue: { color: COLORS.textPrimary, fontSize: 14, fontWeight: "800", letterSpacing: 1 },
  timeInputRow: { flexDirection: "row", alignItems: "flex-end", gap: 8, marginTop: 12 },
  inputLabel: { color: COLORS.textMuted, fontSize: 10, fontWeight: "700", marginBottom: 4 },
  input: {
    backgroundColor: COLORS.bgInput,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    color: COLORS.textPrimary,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 13,
    fontWeight: "700",
  },
  searchBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: COLORS.brandCyan,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
  },
  searchBtnText: { color: COLORS.navyDeep, fontSize: 12, fontWeight: "800" },
  hoursGrid: { flexDirection: "row", flexWrap: "wrap", gap: 4, marginTop: 10, marginBottom: 12 },
  hourBox: {
    width: "11.3%",
    paddingVertical: 6,
    borderRadius: 5,
    alignItems: "center",
    backgroundColor: COLORS.bgInput,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  hourBoxActive: {
    backgroundColor: COLORS.cyanBg,
    borderColor: COLORS.brandCyan,
  },
  hourText: { color: COLORS.textMuted, fontSize: 10, fontWeight: "700" },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: COLORS.brandCyan,
    paddingVertical: 12,
    borderRadius: 10,
  },
  btnDisabled: { opacity: 0.45 },
  primaryBtnText: { color: COLORS.navyDeep, fontSize: 12, fontWeight: "800" },
  centerBox: { padding: 24, alignItems: "center" },
  segCard: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 12,
  },
  segTitle: { color: COLORS.textPrimary, fontSize: 13, fontWeight: "700", marginBottom: 3 },
  segDlBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.brandCyan,
    backgroundColor: COLORS.cyanBg,
  },
  segDlText: { color: COLORS.brandCyan, fontSize: 11, fontWeight: "800" },
});
