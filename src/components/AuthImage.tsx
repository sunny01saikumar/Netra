import React, { useEffect, useState } from "react";
import { Image, ImageResizeMode, ImageStyle, StyleProp, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../context/AuthContext";
import { COLORS } from "../theme/colors";

interface AuthImageProps {
  path: string;
  style?: StyleProp<ImageStyle>;
  resizeMode?: ImageResizeMode;
}

export function AuthImage({ path, style, resizeMode = "cover" }: AuthImageProps) {
  const { api } = useAuth();
  const [uri, setUri] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setUri(null);
    api
      .fetchSnapshotDataUri(path, controller.signal)
      .then((dataUri) => {
        if (active) setUri(dataUri);
      })
      .catch(() => {
        // Leave dark placeholder if snapshot fails or is deleted
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [api, path]);

  if (!uri) {
    return (
      <View
        style={[
          style,
          {
            backgroundColor: COLORS.bgInput,
            alignItems: "center",
            justifyContent: "center",
          },
        ]}
      >
        <Ionicons name="image-outline" size={20} color={COLORS.textMuted} />
      </View>
    );
  }

  return <Image source={{ uri }} style={style} resizeMode={resizeMode} />;
}
