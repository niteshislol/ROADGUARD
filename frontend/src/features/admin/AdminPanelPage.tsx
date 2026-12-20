import { useCallback, useEffect, useState } from 'react';
import { BellRing, Check, RefreshCw, ShieldAlert, WifiOff } from 'lucide-react';
import { api } from '@/lib/api';
import { getDemoVehicleProfile } from '@/lib/demoVehicle';
import { formatDateTime, riskColorHex } from '@/lib/format';
import type { AlertRecord, RouteKey, VehicleEventRecord } from '@/types/api';
import {
  DisclosureCallout,
  EmptyState,
  ErrorState,
  LevelBadge,
  LoadingState,
  PageHeader,
  StatusPill,
} from '@/components/ui';

export function AdminPanelPage({
  refreshToken,
  onNavigate,
  onAcknowledgeAll,
}: {
  refreshToken: number;
  onNavigate: (route: RouteKey) => void;
  onAcknowledgeAll: () => void;
}) {
  const [events, setEvents] = useState<VehicleEventRecord[]>([]);
  const [alerts, setAlerts] = useState<AlertRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ackedIds, setAckedIds] = useState<Set<string>>(() => new Set());

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [evtRes, altRes] = await Promise.all([
        api.events({ level: 3, page_size: 20 }),
        api.alerts(),
      ]);
      setEvents(evtRes.items);
      setAlerts(altRes.alerts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Level 3 admin alerts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    onAcknowledgeAll();
  }, [load, refreshToken, onAcknowledgeAll]);

  const alertByEventId = new Map(alerts.map((a) => [a.event_id, a]));
  const queuedCount = alerts.filter((a) => a.state === 'queued_offline').length;

  const ackEvent = (id: string) => {
    setAckedIds((prev) => new Set(prev).add(id));
  };

  if (loading && events.length === 0) return <LoadingState message="Loading Level 3 patrol alerts…" />;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Admin Panel — Level 3 Escalations"
        description="Real-time simulated patrol dispatch feed triggered whenever the Live 3D Simulator crosses into Level 3 Escalation."
        actions={
          <>
            <button
              type="button"
              onClick={() => void load()}
              className="inline-flex items-center gap-1.5 rounded-md border border-line bg-white px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => onNavigate('simulation')}
              className="inline-flex items-center gap-1.5 rounded-md bg-action px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-action-hover"
            >
              Open Live 3D Simulation
            </button>
          </>
        }
      />

      <DisclosureCallout tone="amber">
        <strong>Synthetic demo profiles only — no real ANPR or personal data:</strong> Vehicle name,
        colour, and <span className="font-mono">DEMO-XX-XXXX</span> tags are generated strictly for
        demonstration. No real camera, number-plate recognition, or SMS/Telegram message is active.
      </DisclosureCallout>

      {error && <ErrorState message={error} onRetry={() => void load()} />}

      {/* Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-red-200 bg-red-50/60 p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-red-900">
            <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
            Level 3 Escalations
          </div>
          <div className="mt-1.5 font-mono text-3xl font-bold tabular-nums text-red-800">
            {events.length}
          </div>
          <div className="mt-0.5 text-[11px] text-red-800/80">Latest simulated extreme / repeat events</div>
        </div>

        <div className="rounded-xl border border-line bg-surface p-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
            <WifiOff className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
            Queued Offline (Outbox)
          </div>
          <div className="mt-1.5 font-mono text-3xl font-bold tabular-nums text-amber-700">
            {queuedCount}
          </div>
          <div className="mt-0.5 text-[11px] text-ink-muted">Auto-delivered (sim) when link reconnects</div>
        </div>

        <div className="rounded-xl border border-line bg-surface p-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
            <ShieldAlert className="h-3.5 w-3.5 text-action" aria-hidden="true" />
            Acknowledged (Session)
          </div>
          <div className="mt-1.5 font-mono text-3xl font-bold tabular-nums text-healthy">
            {ackedIds.size}
          </div>
          <div className="mt-0.5 text-[11px] text-ink-muted">Marked reviewed by demo operator</div>
        </div>
      </div>

      {/* Live Level 3 Alert Cards */}
      {events.length === 0 ? (
        <EmptyState
          title="No Level 3 alerts yet"
          description="Run the Overspeeding at Village Crossing scenario in Live 3D Simulation to trigger an instant Level 3 notification here."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {events.map((evt, idx) => {
            const vehicle = getDemoVehicleProfile(evt.id, evt.anon_vehicle_id);
            const alertRow = alertByEventId.get(evt.id);
            const isAcked = ackedIds.has(evt.id);
            const isNewest = idx === 0;

            return (
              <article
                key={evt.id}
                className={`rounded-xl border bg-surface p-5 transition-all ${
                  isNewest && !isAcked
                    ? 'border-red-300 ring-2 ring-red-100'
                    : 'border-line'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <LevelBadge level={evt.alert_level} />
                    {isNewest && !isAcked && (
                      <span className="rounded bg-red-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                        LATEST ALERT
                      </span>
                    )}
                    <StatusPill
                      status={alertRow?.state ?? evt.event_status}
                      label={
                        (alertRow?.state ?? evt.event_status) === 'queued_offline'
                          ? 'Queued offline'
                          : 'Simulated delivered'
                      }
                    />
                  </div>
                  <span className="font-mono text-[11px] text-ink-muted">
                    {formatDateTime(evt.event_time)}
                  </span>
                </div>

                {/* Vehicle Details Strip (Synthetic Demo Profile) */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface-muted p-3.5">
                  <div className="flex items-center gap-3">
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-300 shadow-inner"
                      style={{ backgroundColor: vehicle.colorHex }}
                      title={`Colour: ${vehicle.colorName}`}
                      aria-hidden="true"
                    />
                    <div>
                      <div className="text-sm font-semibold text-ink">{vehicle.vehicleName}</div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
                        <span className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[11px] font-semibold text-ink">
                          {vehicle.demoNumber}
                        </span>
                        <span>{vehicle.colorName}</span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="font-mono text-2xl font-bold leading-none tabular-nums text-red-700">
                      {evt.speed_kmh !== null ? evt.speed_kmh.toFixed(0) : '—'}
                      <span className="ml-1 text-xs font-normal text-ink-muted">km/h</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-ink-muted">
                      Limit {evt.speed_limit_kmh.toFixed(0)} km/h
                    </div>
                  </div>
                </div>

                {/* Alert Context */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="text-ink-muted">Location:</span>{' '}
                    <strong className="text-ink">{evt.segment_name}</strong>
                  </div>
                  <div>
                    <span className="text-ink-muted">Risk score:</span>{' '}
                    <strong
                      className="font-mono tabular-nums"
                      style={{ color: riskColorHex(evt.risk_score) }}
                    >
                      {evt.risk_score !== null ? `${evt.risk_score.toFixed(1)} / 100` : '—'}
                    </strong>
                  </div>
                </div>

                <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
                  {evt.extreme_speed
                    ? `Extreme overspeed (${evt.speed_kmh?.toFixed(0)} km/h vs ${evt.speed_limit_kmh.toFixed(0)} km/h limit). Local Level 2 strobe/board alarm remains active.`
                    : `Repeated high-risk event triggered additive Level 3 escalation on ${evt.segment_name}.`}
                </p>

                <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
                  <span className="font-mono text-[10px] text-ink-muted">
                    Receipt: {alertRow?.delivery_receipt ?? 'Pending reconnect'} · Synthetic demo ID
                  </span>
                  <button
                    type="button"
                    disabled={isAcked}
                    onClick={() => ackEvent(evt.id)}
                    className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium ${
                      isAcked
                        ? 'border-green-200 bg-green-50 text-green-800'
                        : 'border-line bg-white text-ink hover:bg-surface-muted'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    {isAcked ? 'Acknowledged' : 'Acknowledge'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
