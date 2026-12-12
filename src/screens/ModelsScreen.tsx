import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { useAuth } from "../context/AuthContext";
import { COLORS } from "../theme/colors";
import { ModelRuntimeStatus, RegisteredModel } from "../types/netra";

export function ModelsScreen() {
  const { api } = useAuth();
  const [models, setModels] = useState<RegisteredModel[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [runtimeMap, setRuntimeMap] = useState<Record<string, ModelRuntimeStatus>>({});
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadModels = useCallback(async () => {
    try {
      setError(null);
      const [reg, health] = await Promise.all([api.getModels(), api.getSystemHealth()]);
      setModels(reg);
      setSelectedIds(health.selected_models || []);
      setRuntimeMap(health.models || {});
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load AI models");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [api]);

  useEffect(() => {
    loadModels();
  }, [loadModels]);

  const handleToggle = async (modelId: string) => {
    setTogglingId(modelId);
    try {
      await api.toggleModel(modelId);
      await loadModels();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to toggle model");
    } finally {
      setTogglingId(null);
    }
  };

  if (loading && models.length === 0) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.brandCyan} />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            loadModels();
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

      {models.map((m) => {
        const enabled = selectedIds.includes(m.id);
        const rt = runtimeMap[m.id];
        return (
          <View key={m.id} style={styles.card}>
            <View style={styles.row}>
              <View style={styles.titleCol}>
                <Text style={styles.name}>
                  {m.icon} {m.name}
                </Text>
                <Text style={styles.category}>{m.category.toUpperCase()} · {m.model_type}</Text>
              </View>
              <Switch
                value={enabled}
                disabled={togglingId === m.id}
                onValueChange={() => handleToggle(m.id)}
                trackColor={{ false: COLORS.bgInput, true: COLORS.brandBlue }}
                thumbColor={enabled ? COLORS.brandCyan : COLORS.textMuted}
              />
            </View>
            <Text style={styles.desc}>{m.description}</Text>
            <View style={styles.metaRow}>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>
                  Backend: {(rt?.backend || (m.supports_hailo ? "hailo/cpu" : "cpu")).toUpperCase()}
                </Text>
              </View>
              {rt?.last_inference_ms != null && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{rt.last_inference_ms.toFixed(0)} ms</Text>
                </View>
              )}
              {rt?.fps_last_minute != null && rt.fps_last_minute > 0 && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{rt.fps_last_minute.toFixed(2)} fps</Text>
                </View>
              )}
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bgPrimary },
  center: { flex: 1, backgroundColor: COLORS.bgPrimary, alignItems: "center", justifyContent: "center" },
  content: { padding: 16, gap: 12, paddingBottom: 28 },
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
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 },
  titleCol: { flex: 1 },
  name: { color: COLORS.textPrimary, fontSize: 15, fontWeight: "700" },
  category: { color: COLORS.brandCyan, fontSize: 11, fontWeight: "700", marginTop: 2 },
  desc: { color: COLORS.textSecondary, fontSize: 12, lineHeight: 17 },
  metaRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 2 },
  badge: {
    backgroundColor: COLORS.bgInput,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: COLORS.borderBright,
  },
  badgeText: { color: COLORS.textSecondary, fontSize: 11, fontWeight: "600" },
});
