import type {
  AlertRecord,
  AppSettingsMap,
  ConnectivityMode,
  DeviceHealthRecord,
  EvidenceSummaryResponse,
  OutboxRecord,
  OverviewResponse,
  SegmentSummary,
  SimulationPreset,
  SimulationRunPayload,
  SimulationRunResponse,
  VehicleEventRecord,
  WorkOrderRecord,
  WorkOrderStatus,
} from '@/types/api';

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') || '';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${API_BASE}${path}`;
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new ApiError(
      'Local API server unreachable. Ensure the FastAPI backend is running on port 8000.',
      0,
    );
  }

  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const body = (await response.json()) as { detail?: string | Array<{ msg?: string }> };
      if (typeof body.detail === 'string') {
        detail = body.detail;
      } else if (Array.isArray(body.detail) && body.detail[0]?.msg) {
        detail = body.detail[0].msg;
      }
    } catch {
      // ignore non-JSON errors
    }
    throw new ApiError(detail, response.status);
  }

  return (await response.json()) as T;
}

export const api = {
  health: () =>
    request<{ status: string; mode: string; synthetic_demo_only: boolean; segments_loaded: number }>(
      '/api/health',
    ),

  overview: (hours = 24) => request<OverviewResponse>(`/api/overview?hours=${hours}`),

  segments: () => request<{ items: SegmentSummary[]; synthetic: boolean }>('/api/segments'),

  segmentDetail: (id: string) =>
    request<{
      segment: SegmentSummary;
      events: VehicleEventRecord[];
      work_orders: Array<{
        id: string;
        title: string;
        status: WorkOrderStatus;
        proposed_treatment: string;
        violation_count: number;
        created_at: string;
      }>;
    }>(`/api/segments/${encodeURIComponent(id)}`),

  updateSegment: (
    id: string,
    body: Partial<{
      speed_limit_kmh: number;
      default_visibility_pct: number;
      near_miss_count: number;
      geometry_type: string;
      enabled: boolean;
      notes: string;
    }>,
  ) =>
    request<{ segment: SegmentSummary }>(`/api/segments/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  events: (params: {
    segment_id?: string;
    level?: number | '';
    event_status?: string;
    hours?: number | '';
    page?: number;
    page_size?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params.segment_id) qs.set('segment_id', params.segment_id);
    if (params.level !== undefined && params.level !== '') qs.set('level', String(params.level));
    if (params.event_status) qs.set('event_status', params.event_status);
    if (params.hours !== undefined && params.hours !== '') qs.set('hours', String(params.hours));
    qs.set('page', String(params.page ?? 1));
    qs.set('page_size', String(params.page_size ?? 25));
    return request<{ items: VehicleEventRecord[]; total: number; page: number; page_size: number }>(
      `/api/events?${qs.toString()}`,
    );
  },

  eventDetail: (id: string) =>
    request<{ event: VehicleEventRecord; alerts: AlertRecord[] }>(
      `/api/events/${encodeURIComponent(id)}`,
    ),

  eventsCsvUrl: (params: { segment_id?: string; level?: number | ''; event_status?: string }) => {
    const qs = new URLSearchParams();
    if (params.segment_id) qs.set('segment_id', params.segment_id);
    if (params.level !== undefined && params.level !== '') qs.set('level', String(params.level));
    if (params.event_status) qs.set('event_status', params.event_status);
    return `${API_BASE}/api/events/export.csv?${qs.toString()}`;
  },

  presets: () => request<{ presets: SimulationPreset[] }>('/api/simulations/presets'),

  runSimulation: (payload: SimulationRunPayload) =>
    request<SimulationRunResponse>('/api/simulations/run', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  resetDemo: () =>
    request<{ status: string; message: string; counts: Record<string, number> }>(
      '/api/simulations/reset',
      { method: 'POST' },
    ),

  alerts: (state?: string) =>
    request<{ alerts: AlertRecord[]; outbox: OutboxRecord[]; pending_outbox_count: number }>(
      `/api/alerts${state ? `?state=${encodeURIComponent(state)}` : ''}`,
    ),

  workOrders: (status?: string) =>
    request<{ items: WorkOrderRecord[]; disclaimer: string }>(
      `/api/work-orders${status ? `?status=${encodeURIComponent(status)}` : ''}`,
    ),

  createWorkOrder: (body: { segment_id: string; proposed_treatment?: string; review_notes?: string }) =>
    request<{ work_order: WorkOrderRecord }>('/api/work-orders', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  updateWorkOrder: (
    id: string,
    body: Partial<{ status: WorkOrderStatus; review_notes: string; proposed_treatment: string }>,
  ) =>
    request<{ work_order: WorkOrderRecord }>(`/api/work-orders/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  evidenceSummary: (segmentId?: string) =>
    request<EvidenceSummaryResponse>(
      `/api/evidence/summary${segmentId ? `?segment_id=${encodeURIComponent(segmentId)}` : ''}`,
    ),

  evidenceCsvUrl: (segmentId?: string) =>
    `${API_BASE}/api/evidence/export.csv${segmentId ? `?segment_id=${encodeURIComponent(segmentId)}` : ''}`,

  deviceHealth: () =>
    request<{
      items: DeviceHealthRecord[];
      summary: { total: number; healthy: number; offline: number; fault: number; total_queued_events: number };
    }>('/api/device-health'),

  toggleSensorFault: (nodeId: string, sensor_status: 'ok' | 'fault') =>
    request<{ node: DeviceHealthRecord }>(`/api/nodes/${encodeURIComponent(nodeId)}/sensor-fault`, {
      method: 'PATCH',
      body: JSON.stringify({ sensor_status }),
    }),

  settings: () => request<{ settings: AppSettingsMap; disclaimer: string }>('/api/settings'),

  updateSettings: (body: Partial<AppSettingsMap>) =>
    request<{ settings: AppSettingsMap; status: string }>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  connectivity: () =>
    request<{ mode: ConnectivityMode; pending_outbox_count: number; local_server_reachable: boolean }>(
      '/api/connectivity',
    ),

  setConnectivity: (mode: ConnectivityMode, node_id?: string) =>
    request<{
      mode: ConnectivityMode;
      replayed_count: number;
      pending_outbox_count: number;
      simulated_delivery_note: string;
    }>('/api/connectivity', {
      method: 'PATCH',
      body: JSON.stringify({ mode, node_id }),
    }),

  mapData: () =>
    request<{
      segments: SegmentSummary[];
      connectivity_global: { mode: ConnectivityMode };
      coordinates_disclaimer: string;
    }>('/api/map-data'),
};
