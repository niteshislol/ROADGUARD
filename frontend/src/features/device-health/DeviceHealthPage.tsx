import { useCallback, useEffect, useState } from 'react';
import { BatteryCharging, BatteryLow, ShieldAlert, Wrench } from 'lucide-react';
import { api } from '@/lib/api';
import { formatAge } from '@/lib/format';
import type { DeviceHealthRecord } from '@/types/api';
import {
  DisclosureCallout,
  ErrorState,
  LoadingState,
  PageHeader,
  Panel,
  StatusPill,
} from '@/components/ui';

export function DeviceHealthPage({
  refreshToken,
  onDataChanged,
}: {
  refreshToken: number;
  onDataChanged: () => void;
}) {
  const [items, setItems] = useState<DeviceHealthRecord[]>([]);
  const [summary, setSummary] = useState<{
    total: number;
    healthy: number;
    offline: number;
    fault: number;
    total_queued_events: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.deviceHealth();
      setItems(res.items);
      setSummary(res.summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load device health.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshToken]);

  const handleToggleFault = async (node: DeviceHealthRecord) => {
    setBusyId(node.node_id);
    setError(null);
    try {
      const next = node.sensor_status === 'ok' ? 'fault' : 'ok';
      await api.toggleSensorFault(node.node_id, next);
      await load();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update node fault state.');
    } finally {
      setBusyId(null);
    }
  };

  if (loading && items.length === 0) return <LoadingState />;
  if (error && items.length === 0) return <ErrorState message={error} onRetry={() => void load()} />;

  return (
    <div>
      <PageHeader
        title="Device Health & Fail-Safe Status"
        description="Simulated solar/battery telemetry, heartbeat age, tamper status, outbox depth, and sensor-fault fail-safe CAUTION checks."
      />

      <div className="mb-5">
        <DisclosureCallout tone="amber">
          <strong>Fail-safe rule:</strong> If a speed gate is marked faulty, the node{' '}
          <strong>never invents a speed reading</strong>. It enters static{' '}
          <span className="font-mono">CAUTION — SENSOR CHECK</span> mode and logs the fault event.
          All telemetry shown here is synthetic.
        </DisclosureCallout>
      </div>

      {error && (
        <div className="mb-4">
          <ErrorState message={error} onRetry={() => void load()} />
        </div>
      )}

      {summary && (
        <div className="mb-6 grid grid-cols-2 gap-3.5 sm:grid-cols-4">
          <div className="rounded-lg border border-line bg-surface p-4">
            <div className="text-xs text-ink-muted">Total Demo Nodes</div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">{summary.total}</div>
          </div>
          <div className="rounded-lg border border-line bg-surface p-4">
            <div className="text-xs text-ink-muted">Healthy</div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-healthy">{summary.healthy}</div>
          </div>
          <div className="rounded-lg border border-line bg-surface p-4">
            <div className="text-xs text-ink-muted">Offline / Fault</div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-amber-700">
              {summary.offline} / <span className="text-escalation">{summary.fault}</span>
            </div>
          </div>
          <div className="rounded-lg border border-line bg-surface p-4">
            <div className="text-xs text-ink-muted">Queued Outbox Events</div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">{summary.total_queued_events}</div>
          </div>
        </div>
      )}

      <Panel title="Simulated Roadside Nodes">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {items.map((node) => (
            <div
              key={node.node_id}
              className={`rounded-lg border p-4 text-xs ${
                node.failsafe_active
                  ? 'border-red-300 bg-red-50/40'
                  : 'border-line bg-surface'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-mono text-sm font-semibold text-ink">{node.node_code}</div>
                  <div className="text-ink-muted">{node.segment_name ?? node.segment_id}</div>
                </div>
                <StatusPill status={node.overall_status} />
              </div>

              <div className="mt-3 grid grid-cols-2 gap-y-2 rounded-md border border-line bg-surface-muted p-3">
                <div>
                  <span className="text-ink-muted">Heartbeat:</span>{' '}
                  <strong className="font-mono">{formatAge(node.heartbeat_age_sec)}</strong>
                </div>
                <div className="flex items-center gap-1">
                  {node.solar_charging ? (
                    <BatteryCharging className="h-3.5 w-3.5 text-healthy" aria-hidden="true" />
                  ) : (
                    <BatteryLow className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
                  )}
                  <strong className="font-mono">{node.battery_pct}%</strong>
                  <span className="text-ink-muted">({node.solar_watts}W)</span>
                </div>
                <div>
                  <span className="text-ink-muted">Connectivity:</span>{' '}
                  <strong className="capitalize">{node.connectivity_state}</strong>
                </div>
                <div>
                  <span className="text-ink-muted">Enclosure:</span>{' '}
                  <strong className="capitalize">{node.tamper_state}</strong>
                </div>
                <div>
                  <span className="text-ink-muted">Sensor:</span>{' '}
                  <strong className={node.sensor_status === 'ok' ? 'text-healthy' : 'text-escalation'}>
                    {node.sensor_status.toUpperCase()}
                  </strong>
                </div>
                <div>
                  <span className="text-ink-muted">Queued:</span>{' '}
                  <strong className="font-mono">{node.queued_events}</strong>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between gap-2">
                <div className="truncate font-mono text-[11px] text-ink-secondary">
                  Board: {node.board_message}
                </div>
              </div>

              {node.failsafe_active && (
                <div className="mt-2 flex items-center gap-1.5 rounded bg-red-100 px-2.5 py-1.5 text-[11px] font-medium text-red-900">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Fail-safe CAUTION active — no speed reading invented.
                </div>
              )}

              <div className="mt-3 border-t border-line pt-3">
                <button
                  type="button"
                  disabled={busyId === node.node_id}
                  onClick={() => void handleToggleFault(node)}
                  className={`inline-flex w-full items-center justify-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium disabled:opacity-50 ${
                    node.sensor_status === 'ok'
                      ? 'border-red-200 bg-white text-red-800 hover:bg-red-50'
                      : 'border-green-200 bg-green-50 text-green-900 hover:bg-green-100'
                  }`}
                >
                  <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
                  {busyId === node.node_id
                    ? 'Updating…'
                    : node.sensor_status === 'ok'
                      ? 'Simulate sensor fault'
                      : 'Restore sensor healthy'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
