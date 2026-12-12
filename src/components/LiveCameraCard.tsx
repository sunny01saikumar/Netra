import React, { useEffect, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../context/AuthContext";
import { COLORS } from "../theme/colors";
import { CameraConfigItem, CameraHealthEntry } from "../types/netra";

interface LiveCameraCardProps {
  camera: CameraConfigItem;
  health?: CameraHealthEntry;
  refreshMs: number;
  paused: boolean;
  onPress: () => void;
}

export function LiveCameraCard({
  camera,
  health,
  refreshMs,
  paused,
  onPress,
}: LiveCameraCardProps) {
  const { api } = useAuth();
  const [tick, setTick] = useState(() => Date.now());
  const [localPaused, setLocalPaused] = useState(false);
  const [hasError, setHasError] = useState(false);

  const isPaused = paused || localPaused || !camera.enabled;

  useEffect(() => {
    if (isPaused) return;
    setTick(Date.now());
    const id = setInterval(() => setTick(Date.now()), refreshMs);
    return () => clearInterval(id);
  }, [isPaused, refreshMs, camera.id]);

  const online = health ? health.connected : camera.connected;
  const fps = health?.capture_fps_10s ?? camera.processing_fps;

  return (
    <Pressable style={styles.card} onPress={onPress}>
      <View style={styles.header}>
        <View style={styles.titleWrap}>
          <View style={[styles.dot, { backgroundColor: online ? COLORS.brandEmerald : COLORS.coral }]} />
          <Text style={styles.name} numberOfLines={1}>
            {camera.name || camera.id}
          </Text>
          <Text style={styles.camId}>{camera.id}</Text>
        </View>
        <View style={styles.badges}>
          <View style={styles.fpsPill}>
            <Text style={styles.fpsText}>{fps.toFixed(1)} fps</Text>
          </View>
          <Pressable
            hitSlop={8}
            onPress={(e) => {
              e.stopPropagation();
              setLocalPaused((p) => !p);
            }}
            style={styles.pauseBtn}
          >
            <Ionicons
              name={isPaused ? "play" : "pause"}
              size={14}
              color={COLORS.textPrimary}
            />
          </Pressable>
        </View>
      </View>

      <View style={styles.imageBox}>
        <Image
          source={api.getCameraFrameSource(camera.id, tick, !isPaused)}
          style={styles.image}
          resizeMode="cover"
          onLoad={() => setHasError(false)}
          onError={() => setHasError(true)}
        />
        {isPaused && (
          <View style={styles.overlayBadge}>
            <Text style={styles.overlayText}>PAUSED</Text>
          </View>
        )}
        {hasError && !isPaused && (
          <View style={styles.overlayBadge}>
            <Text style={styles.overlayText}>CONNECTING...</Text>
          </View>
        )}
      </View>

      <View style={styles.footer}>
        <Text style={styles.footerText}>
          {(camera.selected_model_ids || camera.model_ids || []).length} AI models active
        </Text>
        <Text style={styles.footerLink}>Details →</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: "hidden",
    marginBottom: 14,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  titleWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  name: {
    color: COLORS.textPrimary,
    fontWeight: "700",
    fontSize: 15,
    maxWidth: 150,
  },
  camId: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: "600",
  },
  badges: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  fpsPill: {
    backgroundColor: COLORS.cyanBg,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  fpsText: {
    color: COLORS.brandCyan,
    fontSize: 11,
    fontWeight: "700",
  },
  pauseBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: COLORS.bgCardElevated,
    alignItems: "center",
    justifyContent: "center",
  },
  imageBox: {
    width: "100%",
    aspectRatio: 16 / 9,
    backgroundColor: "#07111e",
    position: "relative",
  },
  image: {
    width: "100%",
    height: "100%",
  },
  overlayBadge: {
    position: "absolute",
    top: 10,
    left: 10,
    backgroundColor: "rgba(8, 22, 60, 0.85)",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: COLORS.borderBright,
  },
  overlayText: {
    color: COLORS.textPrimary,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.8,
  },
  footer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: COLORS.bgSecondary,
  },
  footerText: {
    color: COLORS.textSecondary,
    fontSize: 12,
  },
  footerLink: {
    color: COLORS.brandCyan,
    fontSize: 12,
    fontWeight: "600",
  },
});
