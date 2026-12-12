# Netra — Intelligent Vision Mobile App

React Native (Expo + TypeScript) mobile companion application for **Netra Edge AI Surveillance** (`edge-rtsp-ai`).

## Features

- **Global HTTPS Connection by Default:** Connects directly to `https://pi.tail8ea7a1.ts.net` over public HTTPS (Tailscale Funnel) on any Wi-Fi or 4G/5G network without needing VPN or manual IP pinging, with an optional **Switch Server** toggle and Email MFA/OTP support.
- **Animated Netra Identity:** Animated scanning Netra eye emblem (`react-native-svg` + `Animated`) matching the Netra web dashboard.
- **Live Overview:** Real-time camera availability, events today, unacknowledged alerts, CPU/RAM/Disk/Temperature telemetry, Security Mode (`AWAY` / `HOME` / `NIGHT`), and 30-minute Alert Snooze.
- **Live Cameras:** Auto-refreshing authenticated camera feeds (`1s` / `2s` / `5s`), Pause/Resume controls, and per-camera pipeline diagnostics modal.
- **Real-Time Events:** WebSocket-backed event feed (`/ws/v1/stream`) with category filtering (`All`, `Unack`, `Person`, `Weapon`, `Fire`, `Fall`, `Vehicle`, `Animal`), authenticated snapshots, Acknowledge / Acknowledge All, and Delete.
- **AI Models Control:** View active runtime backends (CPU / Hailo), FPS, and latency, and toggle individual AI models live.
- **System Diagnostics:** Live host, network, accelerator, and SQLite/PostgreSQL storage counts from `/api/v1/system/diagnostics/live`.

## Quick Start

```bash
npm install
npx expo start
```

Scan the QR code in **Expo Go** (Android/iOS) on a device connected to the same LAN or Tailscale network as your Netra Edge server.

### Build Android APK (EAS)

```bash
npx expo prebuild --platform android
# or using EAS Build:
npx eas build -p android --profile preview
```

> `app.json` enables `usesCleartextTraffic: true` via `expo-build-properties` so local HTTP LAN/Tailscale servers (`http://...`) work seamlessly alongside HTTPS Tailscale Funnel URLs.
