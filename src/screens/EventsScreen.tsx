import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { AuthImage } from "../components/AuthImage";
import { useAuth } from "../context/AuthContext";
import { COLORS } from "../theme/colors";
import { NetraEvent } from "../types/netra";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "unack", label: "Unack" },
  { key: "person", label: "Person" },
  { key: "weapon", label: "Weapon" },
  { key: "fire", label: "Fire" },
  { key: "fall", label: "Fall" },
  { key: "vehicle", label: "Vehicle" },
  { key: "animal", label: "Animal" },
];

function getSuppressionReason(evt: NetraEvent): string | null {
  const reason = evt.attributes?.notification_suppression_reason;
  return typeof reason === "string" && reason.length > 0 ? reason : null;
}

function formatTime(ts: number): string {
  try {
    return new Date(ts * 1000).toLocaleString();
  } catch {
    return "";
  }
}

export function EventsScreen() {
  const { api, subscribeWs, refreshUnackCount } = useAuth();
  const [events, setEvents] = useState<NetraEvent[]>([]);
  const [filter, setFilter] = useState("all");
  const [showRepeats, setShowRepeats] = useState(false);
  const [selected, setSelected] = useState<NetraEvent | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadEvents = useCallback(async () => {
    try {
      setError(null);
      const list = await api.getEvents(120);
      setEvents(list);
      await refreshUnackCount();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load events");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [api, refreshUnackCount]);

  useEffect(() => {
    loadEvents();
    const unsub = subscribeWs((msg) => {
      if (msg.type === "event" || msg.event_id) {
        loadEvents();
      }
    });
    return unsub;
  }, [loadEvents, subscribeWs]);

  const repeatCount = useMemo(
    () => events.filter((e) => getSuppressionReason(e) !== null).length,
    [events]
  );

  const filtered = useMemo(() => {
    const base = showRepeats ? events : events.filter((e) => getSuppressionReason(e) === null);
    if (filter === "all") return base;
    if (filter === "unack") return base.filter((e) => !e.acknowledged);
    return base.filter((e) =>
      `${e.class_name} ${e.object_type} ${e.model_id}`.toLowerCase().includes(filter)
    );
  }, [events, filter, showRepeats]);

  const handleAck = async (eventId: string) => {
    try {
      await api.acknowledgeEvent(eventId);
      setEvents((prev) =>
        prev.map((e) => (e.event_id === eventId ? { ...e, acknowledged: true } : e))
      );
      if (selected?.event_id === eventId) {
        setSelected({ ...selected, acknowledged: true });
      }
      await refreshUnackCount();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Acknowledge failed");
    }
  };

  const handleAckAll = async () => {
    try {
      await api.acknowledgeAllEvents();
      setEvents((prev) => prev.map((e) => ({ ...e, acknowledged: true })));
      await refreshUnackCount();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Acknowledge all failed");
    }
  };

  const handleDelete = (eventId: string) => {
    Alert.alert("Delete Event", "Remove this event and its snapshot?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await api.deleteEvent(eventId);
            setEvents((prev) => prev.filter((e) => e.event_id !== eventId));
            setSelected(null);
            await refreshUnackCount();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Delete failed");
          }
        },
      },
    ]);
  };

  if (loading && events.length === 0) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.brandCyan} />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <View style={styles.topBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {FILTERS.map((f) => (
            <Pressable
              key={f.key}
              style={[styles.chip, filter === f.key && styles.chipActive]}
              onPress={() => setFilter(f.key)}
            >
              <Text style={[styles.chipText, filter === f.key && styles.chipTextActive]}>
                {f.label}
              </Text>
            </Pressable>
          ))}
          <Pressable
            style={[styles.chip, showRepeats && styles.chipActive]}
            onPress={() => setShowRepeats((v) => !v)}
          >
            <Text style={[styles.chipText, showRepeats && styles.chipTextActive]}>
              {showRepeats ? "Showing Repeats" : `Repeats (${repeatCount})`}
            </Text>
          </Pressable>
        </ScrollView>
        <Pressable style={styles.ackAllBtn} onPress={handleAckAll}>
          <Ionicons name="checkmark-done" size={16} color={COLORS.brandEmerald} />
          <Text style={styles.ackAllText}>Ack All</Text>
        </Pressable>
      </View>

      {error && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.event_id}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadEvents();
            }}
            tintColor={COLORS.brandCyan}
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>No matching events found.</Text>
          </View>
        }
        renderItem={({ item }) => {
          const isRepeat = getSuppressionReason(item) !== null;
          return (
            <Pressable style={styles.card} onPress={() => setSelected(item)}>
              {item.snapshot_path ? (
                <AuthImage path={item.snapshot_path} style={styles.thumb} />
              ) : (
                <View style={[styles.thumb, styles.thumbPlaceholder]}>
                  <Ionicons name="videocam" size={22} color={COLORS.textMuted} />
                </View>
              )}
              <View style={styles.cardBody}>
                <View style={styles.cardHead}>
                  <Text style={styles.classLabel}>
                    {(item.person_name || item.class_name || item.object_type).toUpperCase()}
                  </Text>
                  <View style={styles.pillsRow}>
                    {isRepeat && (
                      <View style={[styles.statusPill, { backgroundColor: COLORS.cyanBg }]}>
                        <Text style={{ color: COLORS.brandCyan, fontSize: 10, fontWeight: "700" }}>
                          REPEAT
                        </Text>
                      </View>
                    )}
                    <View
                      style={[
                        styles.statusPill,
                        { backgroundColor: item.acknowledged ? COLORS.emeraldBg : COLORS.amberBg },
                      ]}
                    >
                      <Text
                        style={{
                          color: item.acknowledged ? COLORS.brandEmerald : COLORS.amber,
                          fontSize: 10,
                          fontWeight: "700",
                        }}
                      >
                        {item.acknowledged ? "ACK" : "NEW"}
                      </Text>
                    </View>
                  </View>
                </View>
                <Text style={styles.metaLine}>
                  {item.camera_id} · {Math.round((item.confidence || 0) * 100)}% ·{" "}
                  {item.model_id.replace(/_/g, " ")}
                </Text>
                <Text style={styles.timeLine}>{formatTime(item.start_time)}</Text>
              </View>
            </Pressable>
          );
        }}
      />

      <Modal visible={Boolean(selected)} animationType="slide" onRequestClose={() => setSelected(null)}>
        {selected && (
          <View style={styles.modalRoot}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {(selected.person_name || selected.class_name).toUpperCase()} · {selected.camera_id}
              </Text>
              <Pressable style={styles.closeBtn} onPress={() => setSelected(null)}>
                <Ionicons name="close" size={22} color={COLORS.textPrimary} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.modalBody}>
              {selected.snapshot_path && (
                <AuthImage
                  path={selected.snapshot_path}
                  style={styles.fullSnap}
                  resizeMode="contain"
                />
              )}
              <View style={styles.detailCard}>
                <Text style={styles.detailLine}>Event ID: {selected.event_id}</Text>
                <Text style={styles.detailLine}>
                  Confidence: {Math.round((selected.confidence || 0) * 100)}% · Severity:{" "}
                  {selected.severity}
                </Text>
                <Text style={styles.detailLine}>Model: {selected.model_id}</Text>
                <Text style={styles.detailLine}>Time: {formatTime(selected.start_time)}</Text>
                {getSuppressionReason(selected) && (
                  <Text style={styles.detailLine}>
                    Suppression: {getSuppressionReason(selected)}
                  </Text>
                )}
              </View>
              <View style={styles.actionsRow}>
                {!selected.acknowledged && (
                  <Pressable
                    style={[styles.actionBtn, { backgroundColor: COLORS.emeraldBg, borderColor: COLORS.brandEmerald }]}
                    onPress={() => handleAck(selected.event_id)}
                  >
                    <Text style={{ color: COLORS.brandEmerald, fontWeight: "700" }}>Acknowledge</Text>
                  </Pressable>
                )}
                <Pressable
                  style={[styles.actionBtn, { backgroundColor: COLORS.dangerBg, borderColor: COLORS.coral }]}
                  onPress={() => handleDelete(selected.event_id)}
                >
                  <Text style={{ color: COLORS.coral, fontWeight: "700" }}>Delete Event</Text>
                </Pressable>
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
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.bgSecondary,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingVertical: 10,
    paddingRight: 12,
  },
  chips: { paddingHorizontal: 12, gap: 8 },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: COLORS.bgInput,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipActive: { backgroundColor: COLORS.cyanBg, borderColor: COLORS.brandCyan },
  chipText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: "600" },
  chipTextActive: { color: COLORS.brandCyan },
  ackAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: COLORS.emeraldBg,
  },
  ackAllText: { color: COLORS.brandEmerald, fontSize: 12, fontWeight: "700" },
  errorBanner: {
    margin: 12,
    backgroundColor: COLORS.dangerBg,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.coral,
  },
  errorText: { color: COLORS.coral, fontSize: 12 },
  list: { padding: 14, gap: 10, paddingBottom: 28 },
  emptyBox: { padding: 36, alignItems: "center" },
  emptyText: { color: COLORS.textSecondary, fontSize: 14 },
  card: {
    flexDirection: "row",
    backgroundColor: COLORS.bgCard,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: "hidden",
    padding: 10,
    gap: 12,
    alignItems: "center",
  },
  thumb: { width: 92, height: 68, borderRadius: 8, backgroundColor: COLORS.bgInput },
  thumbPlaceholder: { alignItems: "center", justifyContent: "center" },
  cardBody: { flex: 1, gap: 4 },
  cardHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  pillsRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  classLabel: { color: COLORS.textPrimary, fontSize: 14, fontWeight: "800" },
  statusPill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
  metaLine: { color: COLORS.textSecondary, fontSize: 12 },
  timeLine: { color: COLORS.textMuted, fontSize: 11 },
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
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.bgCardElevated,
    alignItems: "center",
    justifyContent: "center",
  },
  modalBody: { padding: 16, gap: 14 },
  fullSnap: { width: "100%", height: 260, borderRadius: 12, backgroundColor: "#050b14" },
  detailCard: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 6,
  },
  detailLine: { color: COLORS.textSecondary, fontSize: 13 },
  actionsRow: { flexDirection: "row", gap: 12 },
  actionBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
  },
});
