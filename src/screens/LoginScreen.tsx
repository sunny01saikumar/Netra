import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { NetraLogo } from "../components/NetraLogo";
import { useAuth } from "../context/AuthContext";
import { NetraApiClient } from "../services/api";
import { normalizeServerUrl } from "../services/storage";
import { COLORS } from "../theme/colors";

export function LoginScreen() {
  const { serverUrl, savedServers, signIn, submitOtp } = useAuth();
  const [urlInput, setUrlInput] = useState(serverUrl);
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [challenge, setChallenge] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [testing, setTesting] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setUrlInput(serverUrl);
  }, [serverUrl]);

  const handleTestServer = async () => {
    setError(null);
    setStatusNote(null);
    const normalized = normalizeServerUrl(urlInput);
    if (!normalized) {
      setError("Enter a Netra server URL first.");
      return;
    }
    setTesting(true);
    try {
      const client = new NetraApiClient(normalized);
      const res = await client.checkHealthz();
      setStatusNote(`Server reachable (${res.status}, uptime ${Math.floor(res.uptime_seconds / 60)}m)`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reach Netra server");
    } finally {
      setTesting(false);
    }
  };

  const handleLogin = async () => {
    setError(null);
    setStatusNote(null);
    if (!urlInput.trim() || !username.trim() || !password) {
      setError("Server URL, username, and password are required.");
      return;
    }
    setLoading(true);
    try {
      const result = await signIn(urlInput, username, password);
      if (result.status === "otp") {
        setChallenge(result.challenge);
        setPassword("");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setLoading(false);
    }
  };

  const handleOtp = async () => {
    if (!challenge || !otpCode.trim()) {
      setError("Enter the verification code sent to your email.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await submitOtp(challenge, otpCode);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid verification code");
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.heroCard}>
          <View style={styles.brandRow}>
            <NetraLogo size={54} />
            <View>
              <Text style={styles.brandTitle}>NETRA</Text>
              <Text style={styles.brandSub}>INTELLIGENT VISION</Text>
            </View>
          </View>
          <Text style={styles.heroHeadline}>Edge AI Security in Your Pocket</Text>
          <Text style={styles.heroCopy}>
            Connect over LAN, Tailscale, or Tailscale Funnel HTTPS to view live cameras, AI
            detections, and system health.
          </Text>
        </View>

        <View style={styles.formCard}>
          <Text style={styles.sectionTitle}>
            {challenge ? "Email Verification" : "Connect & Sign In"}
          </Text>

          {!challenge ? (
            <>
              <Text style={styles.label}>Netra Edge Server URL</Text>
              <View style={styles.urlRow}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  value={urlInput}
                  onChangeText={setUrlInput}
                  placeholder="http://100.113.88.61:8000"
                  placeholderTextColor={COLORS.textMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                />
                <Pressable style={styles.testBtn} onPress={handleTestServer} disabled={testing}>
                  {testing ? (
                    <ActivityIndicator size="small" color={COLORS.brandCyan} />
                  ) : (
                    <Text style={styles.testBtnText}>Ping</Text>
                  )}
                </Pressable>
              </View>

              {savedServers.length > 0 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsRow}>
                  {savedServers.map((s) => (
                    <Pressable
                      key={s}
                      style={[
                        styles.chip,
                        normalizeServerUrl(urlInput) === s && styles.chipActive,
                      ]}
                      onPress={() => setUrlInput(s)}
                    >
                      <Text style={styles.chipText}>{s.replace(/^https?:\/\//, "")}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              )}

              <Text style={styles.label}>Username</Text>
              <TextInput
                style={styles.input}
                value={username}
                onChangeText={setUsername}
                placeholder="admin"
                placeholderTextColor={COLORS.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
              />

              <Text style={styles.label}>Password</Text>
              <TextInput
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                placeholder="Enter dashboard password"
                placeholderTextColor={COLORS.textMuted}
                secureTextEntry
                autoCapitalize="none"
              />
            </>
          ) : (
            <>
              <Text style={styles.otpHint}>
                Enter the 6-digit verification code sent to the configured security email.
              </Text>
              <Text style={styles.label}>Verification Code</Text>
              <TextInput
                style={styles.input}
                value={otpCode}
                onChangeText={setOtpCode}
                placeholder="123456"
                placeholderTextColor={COLORS.textMuted}
                keyboardType="number-pad"
              />
            </>
          )}

          {statusNote && (
            <View style={styles.okBanner}>
              <Text style={styles.okText}>{statusNote}</Text>
            </View>
          )}
          {error && (
            <View style={styles.errBanner}>
              <Text style={styles.errText}>{error}</Text>
            </View>
          )}

          <Pressable
            style={[styles.primaryBtn, loading && styles.primaryBtnDisabled]}
            onPress={challenge ? handleOtp : handleLogin}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color={COLORS.navyDeep} />
            ) : (
              <Text style={styles.primaryBtnText}>
                {challenge ? "Verify Code" : "Sign In to Netra"}
              </Text>
            )}
          </Pressable>

          {challenge && (
            <Pressable
              style={styles.secondaryLink}
              onPress={() => {
                setChallenge(null);
                setOtpCode("");
                setError(null);
              }}
            >
              <Text style={styles.secondaryLinkText}>Back to login</Text>
            </Pressable>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bgPrimary,
  },
  scroll: {
    flexGrow: 1,
    justifyContent: "center",
    padding: 20,
    gap: 18,
  },
  heroCard: {
    backgroundColor: COLORS.bgSecondary,
    borderRadius: 18,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 14,
  },
  brandTitle: {
    color: COLORS.textPrimary,
    fontSize: 24,
    fontWeight: "800",
    letterSpacing: 3,
  },
  brandSub: {
    color: COLORS.brandCyan,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 2,
    marginTop: 2,
  },
  heroHeadline: {
    color: COLORS.textPrimary,
    fontSize: 20,
    fontWeight: "700",
    marginBottom: 6,
  },
  heroCopy: {
    color: COLORS.textSecondary,
    fontSize: 13,
    lineHeight: 19,
  },
  formCard: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 18,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sectionTitle: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 14,
  },
  label: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 6,
    marginTop: 10,
  },
  urlRow: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
  },
  input: {
    backgroundColor: COLORS.bgInput,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.borderBright,
    color: COLORS.textPrimary,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
  },
  testBtn: {
    backgroundColor: COLORS.cyanBg,
    borderWidth: 1,
    borderColor: COLORS.brandBlue,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    minWidth: 62,
    alignItems: "center",
  },
  testBtnText: {
    color: COLORS.brandCyan,
    fontWeight: "700",
    fontSize: 13,
  },
  chipsRow: {
    marginTop: 8,
    marginBottom: 4,
  },
  chip: {
    backgroundColor: COLORS.bgInput,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginRight: 8,
  },
  chipActive: {
    borderColor: COLORS.brandCyan,
    backgroundColor: COLORS.cyanBg,
  },
  chipText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: "600",
  },
  otpHint: {
    color: COLORS.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 6,
  },
  okBanner: {
    marginTop: 12,
    backgroundColor: COLORS.emeraldBg,
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.brandEmerald,
  },
  okText: {
    color: COLORS.brandEmerald,
    fontSize: 12,
    fontWeight: "600",
  },
  errBanner: {
    marginTop: 12,
    backgroundColor: COLORS.dangerBg,
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.coral,
  },
  errText: {
    color: COLORS.coral,
    fontSize: 12,
    fontWeight: "600",
  },
  primaryBtn: {
    marginTop: 18,
    backgroundColor: COLORS.brandCyan,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: "center",
  },
  primaryBtnDisabled: {
    opacity: 0.65,
  },
  primaryBtnText: {
    color: COLORS.navyDeep,
    fontSize: 15,
    fontWeight: "800",
  },
  secondaryLink: {
    marginTop: 14,
    alignItems: "center",
  },
  secondaryLinkText: {
    color: COLORS.brandCyan,
    fontSize: 13,
    fontWeight: "600",
  },
});
