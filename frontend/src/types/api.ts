export type GeometryType = 'straight' | 'village_crossing' | 'steep_descent' | 'blind_curve';
export type ConnectivityMode = 'online' | 'offline';
export type WorkOrderStatus =
  | 'Draft'
  | 'Awaiting Authority Review'
  | 'Approved for Planning'
  | 'Completed'
  | 'Rejected';

export interface SegmentSummary {
  id: string;
  name: string;
  corridor: string;
  road_type: string;
  geometry_type: GeometryType;
  speed_limit_kmh: number;
  default_visibility_pct: number;
  near_miss_count: number;
  illustrative_lat: number;
  illustrative_lng: number;
  schematic_x: number;
  schematic_y: number;
  enabled: boolean;
  notes: string;
  risk_score: number | null;
  risk_label: string;
  last_event_time: string | null;
  last_speed_kmh: number | null;
  l2_l3_count: number;
  node_id: string | null;
  node_code: string | null;
  node_connectivity: string;
  node_sensor_status: string;
  node_battery_pct: number | null;
  recommended_treatment: string;
  synthetic: boolean;
}

export interface RiskFactors {
  components?: Record<string, number>;
  weighted?: Record<string, number>;
  weights?: Record<string, number>;
  speed_ratio?: number;
  history_norm_count?: number;
  disclaimer?: string;
}

export interface LevelTransition {
  stage: string;
  level: number;
  reason: string;
}

export interface VehicleEventRecord {
  id: string;
  segment_id: string;
  segment_name: string;
  node_id: string;
  node_code: string;
  event_time: string;
  anon_vehicle_id: string;
  scenario_name: string;
  speed_kmh: number | null;
  speed_limit_kmh: number;
  gate_distance_m: number;
  gate_a_ts: string | null;
  gate_b_ts: string | null;
  elapsed_ms: number | null;
  response_check_distance_m: number;
  response_check_speed_kmh: number | null;
  driver_response: 'slows' | 'ignores';
  warning_mode: 'on' | 'baseline';
  risk_score: number | null;
  risk_label: string;
  factors: RiskFactors;
  alert_level: number;
  level_2_active: boolean;
  ignored_warning: boolean;
  extreme_speed: boolean;
  repeat_escalation: boolean;
  sensor_fault: boolean;
  board_message: string;
  strobe_active: boolean;
  buzzer_active: boolean;
  buzzer_suppressed_reason: string | null;
  connectivity_state: ConnectivityMode;
  event_status: string;
  level_transitions: LevelTransition[];
  synthetic: boolean;
}

export interface AlertRecord {
  id: string;
  event_id: string;
  segment_id: string;
  segment_name?: string;
  level: number;
  destination_type: string;
  message: string;
  state: string;
  queued_at: string;
  delivered_at: string | null;
  delivery_receipt: string | null;
  synthetic: boolean;
}

export interface OutboxRecord {
  id: string;
  alert_id: string | null;
  node_id: string;
  message_type: string;
  payload: Record<string, unknown>;
  state: string;
  created_at: string;
  replayed_at: string | null;
  receipt_code: string | null;
  synthetic: boolean;
}

export interface SimulationPreset {
  id: string;
  name: string;
  description: string;
  segment_id: string;
  speed_kmh: number;
  speed_limit_kmh: number;
  geometry_type: GeometryType;
  visibility_pct: number;
  pedestrian_present: boolean;
  animal_present: boolean;
  near_miss_count: number;
  driver_response: 'slows' | 'ignores';
  connectivity_state: ConnectivityMode;
  warning_mode: 'on' | 'baseline';
  sensor_fault: boolean;
}

export interface SimulationRunPayload {
  segment_id: string;
  speed_kmh: number;
  speed_limit_kmh: number;
  geometry_type: GeometryType;
  visibility_pct: number;
  pedestrian_present: boolean;
  animal_present: boolean;
  near_miss_count: number;
  driver_response: 'slows' | 'ignores';
  connectivity_state?: ConnectivityMode;
  warning_mode: 'on' | 'baseline';
  sensor_fault?: boolean;
  gate_distance_m?: number;
  response_check_distance_m?: number;
  scenario_name?: string;
  local_hour_override?: number;
}

export interface SimulationRunResponse {
  event: VehicleEventRecord;
  alert: {
    id: string;
    state: string;
    destination_type: string;
    message: string;
    delivery_receipt: string | null;
    synthetic: boolean;
  } | null;
  outbox_message: {
    id: string;
    state: string;
    message_type: string;
    created_at: string;
    synthetic: boolean;
  } | null;
  escalation_reasons: string[];
  disclaimer: string;
}

export interface OverviewResponse {
  kpis: {
    monitored_segments: number;
    active_nodes: number;
    total_nodes: number;
    events_in_period: number;
    high_risk_segments: number;
    pending_work_orders: number;
    healthy_nodes: number;
    device_health_pct: number;
    queued_outbox: number;
  };
  risk_distribution: Array<{ name: string; count: number }>;
  event_trend: Array<{ period: string; total: number; high_risk: number; avg_score: number }>;
  segment_ranking: SegmentSummary[];
  top_intervention: {
    segment_id: string;
    segment_name: string;
    risk_score: number | null;
    recommended_treatment: string;
    l2_l3_count: number;
  } | null;
  recent_events: VehicleEventRecord[];
  connectivity_global: { mode: ConnectivityMode };
  synthetic_banner: string;
  period_hours: number;
}

export interface WorkOrderRecord {
  id: string;
  segment_id: string;
  segment_name: string;
  title: string;
  trigger_evidence: Record<string, unknown>;
  violation_count: number;
  p85_speed_kmh: number | null;
  peak_period: string;
  proposed_treatment: string;
  rationale: string;
  review_notes: string;
  status: WorkOrderStatus;
  created_at: string;
  updated_at: string;
  synthetic: boolean;
}

export interface EvidenceCohortStats {
  sample_count: number;
  mean_kmh: number;
  median_kmh: number;
  p85_kmh: number;
  min_kmh?: number;
  max_kmh?: number;
  samples?: number[];
}

export interface EvidenceComparison {
  segment_id: string;
  segment_name: string;
  speed_limit_kmh: number;
  baseline: EvidenceCohortStats;
  intervention: EvidenceCohortStats;
  change_pct: {
    mean: number | null;
    median: number | null;
    p85: number | null;
  };
  synthetic: boolean;
}

export interface EvidenceSummaryResponse {
  aggregate: {
    baseline: EvidenceCohortStats;
    intervention: EvidenceCohortStats;
    change_pct: {
      mean: number | null;
      median: number | null;
      p85: number | null;
    };
  };
  comparisons: EvidenceComparison[];
  formula: string;
  disclaimer: string;
  synthetic: boolean;
}

export interface DeviceHealthRecord {
  node_id: string;
  node_code: string;
  segment_id: string;
  segment_name?: string;
  overall_status: 'healthy' | 'offline' | 'fault' | 'tamper' | 'low_battery' | 'stale';
  connectivity_state: ConnectivityMode;
  heartbeat_at: string;
  heartbeat_age_sec: number;
  battery_pct: number;
  solar_charging: boolean;
  solar_watts: number;
  sensor_status: 'ok' | 'fault';
  tamper_state: string;
  firmware_version: string;
  board_message: string;
  strobe_active: boolean;
  buzzer_active: boolean;
  queued_events: number;
  failsafe_active: boolean;
  synthetic: boolean;
}

export interface AppSettingsMap {
  weights: { speed: number; geometry: number; visibility: number; vru: number; history: number };
  geometry_risk: Record<GeometryType, number>;
  thresholds: { advisory_min: number; alarm_min: number; extreme_speed_ratio: number };
  history_norm_count: number;
  history_window_days: number;
  repeat_l2_count: number;
  repeat_l2_window_min: number;
  buzzer_cooldown_sec: number;
  quiet_hours: { enabled: boolean; start_hour: number; end_hour: number };
  gate_distance_m: number;
  response_check_distance_m: number;
  connectivity_global: { mode: ConnectivityMode };
}

export type RouteKey =
  | 'landing'
  | 'overview'
  | 'simulation'
  | 'admin'
  | 'map'
  | 'segments'
  | 'events'
  | 'work-orders'
  | 'evidence'
  | 'hardware-lab'
  | 'device-health'
  | 'settings';
