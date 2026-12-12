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

export function DiagnosticsScreen() {
  const { api, serverUrl, signOut } = useAuth();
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
      setError(err instanceof Error ? err.message : "Failed to load diagnostics");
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
        <Text style={styles.title}>Connected Netra Edge Server</Text>
        <Text style={styles.line}>URL: {serverUrl}</Text>
        <Text style={styles.line}>Device ID: {diag?.system?.device_id || "--"}</Text>
        <Text style={styles.line}>Hostname: {diag?.system?.hostname || "--"}</Text>
        <Text style={styles.line}>Platform: {diag?.system?.platform || "--"}</Text>
        <Text style={styles.line}>Python: {diag?.system?.python || "--"}</Text>
        <Text style={styles.line}>Revision: {diag?.system?.checkout_revision || "--"}</Text>
        <Text style={styles.line}>
          IPs: {(diag?.system?.interface_addresses || []).join(", ") || "--"}
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Accelerator & Database</Text>
        <Text style={styles.line}>
          Hailo NPU: {diag?.health?.hailo?.active ? diag.health.hailo.board : "Inactive (CPU fallback)"}
        </Text>
        <Text style={styles.line}>DB Dialect: {diag?.db?.dialect || "--"}</Text>
        <Text style={styles.line}>Events stored: {diag?.db?.counts?.events ?? "--"}</Text>
        <Text style={styles.line}>Detections stored: {diag?.db?.counts?.detections ?? "--"}</Text>
        <Text style={styles.line}>Known people: {diag?.db?.counts?.known_people ?? "--"}</Text>
      </View>

      <Pressable style={styles.logoutBtn} onPress={signOut}>
        <Text style={styles.logoutText}>Sign Out / Switch Netra Server</Text>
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
