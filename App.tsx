import React, { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { NetraLogo } from "./src/components/NetraLogo";
import { AuthProvider, useAuth } from "./src/context/AuthContext";
import { CamerasScreen } from "./src/screens/CamerasScreen";
import { DiagnosticsScreen } from "./src/screens/DiagnosticsScreen";
import { EventsScreen } from "./src/screens/EventsScreen";
import { LoginScreen } from "./src/screens/LoginScreen";
import { ModelsScreen } from "./src/screens/ModelsScreen";
import { OverviewScreen } from "./src/screens/OverviewScreen";
import { PlaybackScreen } from "./src/screens/PlaybackScreen";
import { COLORS } from "./src/theme/colors";

type TabKey = "overview" | "cameras" | "playback" | "events" | "models" | "system";

const TABS: Array<{ key: TabKey; label: string; icon: keyof typeof Ionicons.glyphMap }> = [
  { key: "overview", label: "Overview", icon: "grid-outline" },
  { key: "cameras", label: "Cameras", icon: "videocam-outline" },
  { key: "playback", label: "Playback", icon: "cloud-download-outline" },
  { key: "events", label: "Events", icon: "notifications-outline" },
  { key: "models", label: "Models", icon: "hardware-chip-outline" },
  { key: "system", label: "System", icon: "pulse-outline" },
];

function MainShell() {
  const { booting, token, wsConnected, unackCount, lastWsEvent } = useAuth();
  const [tab, setTab] = useState<TabKey>("overview");
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!lastWsEvent) return;
    if (lastWsEvent.type === "event" || lastWsEvent.event_id || lastWsEvent.class_name) {
      const label = String(lastWsEvent.class_name || lastWsEvent.type || "Alert").toUpperCase();
      const cam = lastWsEvent.camera_id ? ` on ${String(lastWsEvent.camera_id)}` : "";
      setToast(`${label}${cam}`);
      const timer = setTimeout(() => setToast(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [lastWsEvent]);

  if (booting) {
    return (
      <View style={styles.boot}>
        <NetraLogo size={68} />
        <ActivityIndicator color={COLORS.brandCyan} style={{ marginTop: 16 }} />
      </View>
    );
  }

  if (!token) {
    return <LoginScreen />;
  }

  return (
    <SafeAreaView style={styles.shell} edges={["top", "bottom"]}>
      <View style={styles.header}>
        <View style={styles.brand}>
          <NetraLogo size={32} />
          <View>
            <Text style={styles.headerTitle}>NETRA</Text>
            <Text style={styles.headerSub}>INTELLIGENT VISION</Text>
          </View>
        </View>
        <View style={[styles.wsPill, { backgroundColor: wsConnected ? COLORS.emeraldBg : COLORS.amberBg }]}>
          <View
            style={[
              styles.wsDot,
              { backgroundColor: wsConnected ? COLORS.brandEmerald : COLORS.amber },
            ]}
          />
          <Text
            style={{
              color: wsConnected ? COLORS.brandEmerald : COLORS.amber,
              fontSize: 11,
              fontWeight: "700",
            }}
          >
            {wsConnected ? "LIVE" : "SYNC"}
          </Text>
        </View>
      </View>

      <View style={styles.content}>
        {toast && (
          <Pressable style={styles.toast} onPress={() => { setToast(null); setTab("events"); }}>
            <Ionicons name="alert-circle" size={16} color={COLORS.navyDeep} />
            <Text style={styles.toastText}>{toast} — Tap to view</Text>
          </Pressable>
        )}
        {tab === "overview" && <OverviewScreen />}
        {tab === "cameras" && <CamerasScreen />}
        {tab === "playback" && <PlaybackScreen />}
        {tab === "events" && <EventsScreen />}
        {tab === "models" && <ModelsScreen />}
        {tab === "system" && <DiagnosticsScreen />}
      </View>

      <View style={styles.tabBar}>
        {TABS.map((t) => {
          const active = tab === t.key;
          return (
            <Pressable key={t.key} style={styles.tabBtn} onPress={() => setTab(t.key)}>
              <View style={styles.iconWrap}>
                <Ionicons
                  name={t.icon}
                  size={20}
                  color={active ? COLORS.brandCyan : COLORS.textMuted}
                />
                {t.key === "events" && unackCount > 0 && (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{unackCount > 99 ? "99+" : unackCount}</Text>
                  </View>
                )}
              </View>
              <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <AuthProvider>
        <MainShell />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  boot: {
    flex: 1,
    backgroundColor: COLORS.navyDeep,
    alignItems: "center",
    justifyContent: "center",
  },
  shell: { flex: 1, backgroundColor: COLORS.bgSecondary },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: COLORS.bgSecondary,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  brand: { flexDirection: "row", alignItems: "center", gap: 10 },
  headerTitle: { color: COLORS.textPrimary, fontSize: 16, fontWeight: "800", letterSpacing: 2 },
  headerSub: { color: COLORS.brandCyan, fontSize: 9, fontWeight: "700", letterSpacing: 1.5 },
  wsPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  wsDot: { width: 7, height: 7, borderRadius: 4 },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: COLORS.brandCyan,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  toastText: { color: COLORS.navyDeep, fontSize: 12, fontWeight: "800" },
  content: { flex: 1, backgroundColor: COLORS.bgPrimary },
  tabBar: {
    flexDirection: "row",
    backgroundColor: COLORS.bgSecondary,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingVertical: 6,
  },
  tabBtn: { flex: 1, alignItems: "center", justifyContent: "center", gap: 3 },
  iconWrap: { position: "relative" },
  badge: {
    position: "absolute",
    top: -5,
    right: -12,
    backgroundColor: COLORS.coral,
    borderRadius: 999,
    minWidth: 18,
    height: 16,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { color: "#fff", fontSize: 9, fontWeight: "800" },
  tabLabel: { color: COLORS.textMuted, fontSize: 9, fontWeight: "600" },
  tabLabelActive: { color: COLORS.brandCyan },
});
