export interface AuthLoginResponse {
  access_token?: string;
  token_type?: string;
  challenge?: string;
}

export interface ModelRuntimeStatus {
  backend: string;
  frames_processed: number;
  last_inference_ms: number | null;
  error: string | null;
  variant: string | null;
  fallback_reason: string | null;
  cpu_failover_active: boolean;
  fps_last_minute: number;
  application_busy_percent: number;
}

export interface CameraHealthEntry {
  connected: boolean;
  state: string;
  frame_age_seconds: number | null;
  frames_captured: number;
  capture_fps_10s: number;
  ai_submission_fps_10s: number;
  reconnects: number;
  last_error: string | null;
  processing_fps: number;
  monitoring_active: boolean;
}

export interface SystemMetrics {
  cpu_percent: number;
  memory_percent: number;
  memory_used_mb: number;
  memory_total_mb: number;
  disk_percent: number;
  disk_used_gb: number;
  disk_total_gb: number;
  cpu_temp?: string | null;
  thermal_throttling?: boolean;
}

export interface WatchdogAlert {
  alert: string;
  active_for_seconds: number;
  severity: string;
}

export interface HailoStatus {
  active: boolean;
  board: string;
  architecture: string;
  compute_tops: number;
  device_name: string;
  driver_status: string;
  firmware_version: string;
  utilization_percent: number;
  fps: number;
  latency_ms: number;
  frames_processed: number;
  active_models: string[];
}

export interface SystemHealthResponse {
  status: string;
  ai_worker_alive: boolean;
  models: Record<string, ModelRuntimeStatus>;
  selected_models: string[];
  camera_status: Record<string, CameraHealthEntry>;
  hailo: HailoStatus;
  watchdog?: {
    enabled: boolean;
    active_alerts: WatchdogAlert[];
  };
  device_id: string;
  hostname: string;
  site_name: string;
  cameras_configured: number;
  cameras_enabled: number;
  inference_backend: string;
  uptime_seconds: number;
  events_today: number;
  metrics: SystemMetrics;
}

export interface CameraConfigItem {
  id: string;
  name: string;
  rtsp_url: string;
  enabled: boolean;
  processing_fps: number;
  model_ids: string[];
  selected_model_ids: string[];
  monitoring_active: boolean;
  connected: boolean;
  frames_captured: number;
  night_mode?: string;
}

export interface NetraEvent {
  event_id: string;
  camera_id: string;
  object_id?: number | null;
  event_type: string;
  object_type: string;
  class_name: string;
  model_id: string;
  person_name?: string | null;
  identity_status?: string | null;
  attributes?: Record<string, unknown>;
  start_time: number;
  end_time?: number | null;
  duration?: number | null;
  confidence: number;
  snapshot_path?: string | null;
  clip_path?: string | null;
  status: string;
  acknowledged: boolean;
  severity: string;
  is_loitering?: boolean;
  resolution_status?: string;
  created_at?: string;
}

export interface RegisteredModel {
  id: string;
  name: string;
  description: string;
  icon: string;
  category: string;
  model_type: string;
  hailo_only: boolean;
  available: boolean;
  supports_hailo: boolean;
  default_variant: string | null;
  camera_calibration: boolean;
}

export interface LiveDiagnosticsResponse {
  timestamp: string;
  system: {
    device_id: string;
    site_name: string;
    hostname: string;
    python: string;
    platform: string;
    checkout_revision: string;
    interface_addresses: string[];
    uptime_seconds: number;
  };
  health: SystemHealthResponse;
  storage?: {
    disk_percent?: number;
    snapshot_bytes?: number;
    snapshot_files?: number;
  };
  db?: {
    dialect: string;
    counts?: {
      events?: number;
      detections?: number;
      notifications?: number;
      known_people?: number;
    };
  };
}

export interface SnoozeItem {
  camera_id?: string | null;
  until?: number;
  minutes_remaining?: number;
  reason?: string;
}

export interface WsStreamMessage {
  type?: string;
  event?: NetraEvent;
  event_id?: string;
  camera_id?: string;
  class_name?: string;
  severity?: string;
  [key: string]: unknown;
}

export interface NvrChannel {
  id: number;
  track_id: number;
  name: string;
  ip: string;
  model?: string;
  online: boolean;
}

export interface NvrStorageInfo {
  total_mb: number;
  free_mb: number;
  used_mb: number;
  used_percent: number;
  total_human: string;
  free_human: string;
  used_human: string;
  status: string;
}

export interface NvrStatusResponse {
  connected: boolean;
  device_name?: string;
  model?: string;
  manufacturer?: string;
  firmware?: string;
  local_time?: string;
  error?: string;
  storage?: NvrStorageInfo;
  channels: NvrChannel[];
}

export interface NvrSegment {
  index: number;
  track_id: number;
  name: string;
  start_time: string;
  end_time: string;
  start_display: string;
  end_display: string;
  start_clock: string;
  end_clock: string;
  duration_seconds: number;
  size_bytes: number;
  size_human: string;
  playback_uri: string;
  hour_buckets: number[];
}

export interface NvrHourBucket {
  hour: number;
  label: string;
  has_recording: boolean;
  segment_count: number;
  approx_bytes: number;
}

export interface NvrRecordingsResponse {
  channel_id: number;
  track_id: number;
  date: string;
  start_time: string;
  end_time: string;
  segment_count: number;
  total_bytes: number;
  total_size_human: string;
  total_duration_seconds: number;
  hourly_summary: NvrHourBucket[];
  segments: NvrSegment[];
}

export interface NvrDownloadTicketRequest {
  camera_id?: string;
  nvr_id?: string;
  channel?: number;
  date: string;
  mode: "full_day" | "range" | "segment";
  start_time?: string;
  end_time?: string;
  playback_uri?: string;
  segment_index?: number;
  trim_to_range?: boolean;
}

export interface NvrDownloadTicketResponse {
  ticket: string;
  download_url: string;
  filename: string;
  camera_id?: string | null;
  nvr_id?: string | null;
  channel?: number;
  segment_count: number;
  estimated_bytes: number;
  estimated_size_human: string;
  expires_in_seconds: number;
}

export interface NvrCameraItem {
  camera_id: string;
  camera_name: string;
  enabled: boolean;
  mapped: boolean;
  nvr_id?: string | null;
  nvr_name?: string | null;
  nvr_model?: string | null;
  nvr_connected: boolean;
  nvr_local_time?: string | null;
  nvr_storage?: NvrStorageInfo | null;
  nvr_channel?: number | null;
  nvr_channel_name?: string | null;
  nvr_channel_online: boolean;
}

export interface NvrCamerasResponse {
  cameras: NvrCameraItem[];
}
