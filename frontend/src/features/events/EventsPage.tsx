import { useCallback, useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import { api } from '@/lib/api';
import { formatDateTime, riskColorHex } from '@/lib/format';
import type {
  AlertRecord,
  OutboxRecord,
  SegmentSummary,
  VehicleEventRecord,
} from '@/types/api';
import {
  DisclosureCallout,
  EmptyState,
  ErrorState,
  LevelBadge,
  LoadingState,
  PageHeader,
  Panel,
  StatusPill,
} from '@/components/ui';

export function EventsPage({ refreshToken }: { refreshToken: number }) {
  const [tab, setTab] = useState<'events' | 'alerts' | 'outbox'>('events');
  const [segments, setSegments] = useState<SegmentSummary[]>([]);
  const [events, setEvents] = useState<VehicleEventRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [alerts, setAlerts] = useState<AlertRecord[]>([]);
  const [outbox, setOutbox] = useState<OutboxRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [segFilter, setSegFilter] = useState('');
  const [levelFilter, setLevelFilter] = useState<number | ''>('');
  const [statusFilter, setStatusFilter] = useState('');
  const [hoursFilter, setHoursFilter] = useState<number | ''>('');

  // Selected event drawer
  const [selectedEvent, setSelectedEvent] = useState<VehicleEventRecord | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [segRes, evtRes, altRes] = await Promise.all([
        api.segments(),
        api.events({
          segment_id: segFilter || undefined,
          level: levelFilter,
          event_status: statusFilter || undefined,
          hours: hoursFilter,
          page_size: 100,
        }),
        api.alerts(),
      ]);
      setSegments(segRes.items);
      setEvents(evtRes.items);
      setTotal(evtRes.total);
      setAlerts(altRes.alerts);
      setOutbox(altRes.outbox);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load events & alerts.');
    } finally {
      setLoading(false);
    }
  }, [segFilter, levelFilter, statusFilter, hoursFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData, refreshToken]);

  const csvUrl = api.eventsCsvUrl({
    segment_id: segFilter || undefined,
    level: levelFilter,
    event_status: statusFilter || undefined,
  });

  if (loading && events.length === 0) return <LoadingState />;

  return (
    <div>
      <PageHeader
        title="Events, Alerts & Offline Outbox"
        description="Inspect anonymous synthetic detections, Gate A/B intervals, alert transitions, and store-and-forward queue receipts."
        actions={
          <a
            href={csvUrl}
            className="inline-flex items-center gap-1.5 rounded-md border border-line bg-white px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export Filtered CSV
          </a>
        }
      />

      {error && (
        <div className="mb-4">
          <ErrorState message={error} onRetry={() => void loadData()} />
        </div>
      )}

      <div className="mb-4">
        <DisclosureCallout tone="amber">
          <strong>Simulated notification adapter:</strong> Level 3 alerts are recorded locally and
          marked <span className="font-mono">simulated_delivered</span> or{' '}
          <span className="font-mono">queued_offline</span>. No real SMS, Telegram, or emergency
          dispatch message is sent.
        </DisclosureCallout>
      </div>

      {/* Tabs */}
      <div className="mb-4 flex flex-wrap gap-1 border-b border-line">
        {[
          { key: 'events', label: `Vehicle Events (${total})` },
          { key: 'alerts', label: `Level 3 Alerts (${alerts.length})` },
          {
            key: 'outbox',
            label: `Offline Outbox (${outbox.filter((o) => o.state === 'pending').length} pending)`,
          },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key as 'events' | 'alerts' | 'outbox')}
            className={`border-b-2 px-4 py-2 text-xs font-semibold transition-colors ${
              tab === t.key
                ? 'border-action text-action'
                : 'border-transparent text-ink-muted hover:text-ink'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'events' && (
        <Panel>
          <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <select
              aria-label="Filter by segment"
              value={segFilter}
              onChange={(e) => setSegFilter(e.target.value)}
              className="rounded-md border border-line px-2.5 py-1.5 text-xs"
            >
              <option value="">All segments</option>
              {segments.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by alert level"
              value={levelFilter}
              onChange={(e) =>
                setLevelFilter(e.target.value === '' ? '' : Number(e.target.value))
              }
              className="rounded-md border border-line px-2.5 py-1.5 text-xs"
            >
              <option value="">All levels</option>
              <option value="0">Level 0 (Normal / Fault)</option>
              <option value="1">Level 1 (Advisory)</option>
              <option value="2">Level 2 (Alarm)</option>
              <option value="3">Level 3 (Escalation)</option>
            </select>
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-md border border-line px-2.5 py-1.5 text-xs"
            >
              <option value="">All statuses</option>
              <option value="recorded">Recorded</option>
              <option value="escalated">Escalated</option>
              <option value="queued_offline">Queued offline</option>
              <option value="sensor_fault">Sensor fault</option>
              <option value="baseline">Baseline (warnings off)</option>
            </select>
            <select
              aria-label="Filter by time window"
              value={hoursFilter}
              onChange={(e) =>
                setHoursFilter(e.target.value === '' ? '' : Number(e.target.value))
              }
              className="rounded-md border border-line px-2.5 py-1.5 text-xs"
            >
              <option value="">All time</option>
              <option value="1">Last 1 hour</option>
              <option value="6">Last 6 hours</option>
              <option value="24">Last 24 hours</option>
              <option value="168">Last 7 days</option>
            </select>
          </div>

          {events.length === 0 ? (
            <EmptyState
              title="No matching synthetic events"
              description="Try clearing filters or running a new scenario in Live Simulation."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] text-left text-xs">
                <thead>
                  <tr className="border-b border-line text-ink-muted">
                    <th className="pb-2.5 pr-3 font-medium">Event ID / Time</th>
                    <th className="pb-2.5 pr-3 font-medium">Segment</th>
                    <th className="pb-2.5 pr-3 font-medium">Scenario</th>
                    <th className="pb-2.5 pr-3 font-medium text-right">Speed / Limit</th>
                    <th className="pb-2.5 pr-3 font-medium text-right">Gate Δt</th>
                    <th className="pb-2.5 pr-3 font-medium text-right">Score</th>
                    <th className="pb-2.5 pr-3 font-medium">Level</th>
                    <th className="pb-2.5 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {events.map((evt) => (
                    <tr
                      key={evt.id}
                      onClick={() => setSelectedEvent(evt)}
                      className="cursor-pointer hover:bg-surface-muted"
                    >
                      <td className="py-2.5 pr-3">
                        <div className="font-mono font-medium text-ink">{evt.id}</div>
                        <div className="text-[11px] text-ink-muted">{formatDateTime(evt.event_time)}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-ink">{evt.segment_name}</td>
                      <td className="py-2.5 pr-3 text-ink-secondary">{evt.scenario_name}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                        {evt.speed_kmh !== null ? (
                          <>
                            {evt.speed_kmh.toFixed(0)} / {evt.speed_limit_kmh.toFixed(0)} km/h
                          </>
                        ) : (
                          'FAULT'
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-ink-muted">
                        {evt.elapsed_ms !== null ? `${evt.elapsed_ms.toFixed(0)} ms` : '—'}
                      </td>
                      <td
                        className="py-2.5 pr-3 text-right font-mono font-semibold tabular-nums"
                        style={{ color: riskColorHex(evt.risk_score) }}
                      >
                        {evt.risk_score !== null ? evt.risk_score.toFixed(1) : '—'}
                      </td>
                      <td className="py-2.5 pr-3">
                        <LevelBadge level={evt.alert_level} sensorFault={evt.sensor_fault} />
                      </td>
                      <td className="py-2.5">
                        <StatusPill status={evt.event_status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}

      {tab === 'alerts' && (
        <Panel title="Escalated Level 3 Notifications (Simulated)">
          {alerts.length === 0 ? (
            <EmptyState
              title="No Level 3 escalations yet"
              description="Extreme speeds (>= 1.5x limit) or repeated Level 2 events will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead>
                  <tr className="border-b border-line text-ink-muted">
                    <th className="pb-2.5 pr-3 font-medium">Alert ID</th>
                    <th className="pb-2.5 pr-3 font-medium">Segment</th>
                    <th className="pb-2.5 pr-3 font-medium">Message</th>
                    <th className="pb-2.5 pr-3 font-medium">Delivery State</th>
                    <th className="pb-2.5 font-medium">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {alerts.map((a) => (
                    <tr key={a.id}>
                      <td className="py-2.5 pr-3 font-mono font-medium">{a.id}</td>
                      <td className="py-2.5 pr-3">{a.segment_name ?? a.segment_id}</td>
                      <td className="max-w-md py-2.5 pr-3 text-ink-secondary">{a.message}</td>
                      <td className="py-2.5 pr-3">
                        <StatusPill status={a.state} />
                      </td>
                      <td className="py-2.5 font-mono text-[11px] text-ink-muted">
                        {a.delivery_receipt ?? 'Queued until online'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}

      {tab === 'outbox' && (
        <Panel
          title="Store-and-Forward Outbox"
          subtitle="Level 3 messages queued while simulated node connectivity was offline; replay occurs when toggled back online."
        >
          {outbox.length === 0 ? (
            <EmptyState
              title="Outbox is empty"
              description="Toggle Node Link Offline in the top bar and run an extreme-speed scenario to test queueing."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-xs">
                <thead>
                  <tr className="border-b border-line text-ink-muted">
                    <th className="pb-2.5 pr-3 font-medium">Message ID</th>
                    <th className="pb-2.5 pr-3 font-medium">Node</th>
                    <th className="pb-2.5 pr-3 font-medium">State</th>
                    <th className="pb-2.5 pr-3 font-medium">Created</th>
                    <th className="pb-2.5 pr-3 font-medium">Replayed</th>
                    <th className="pb-2.5 font-medium">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {outbox.map((o) => (
                    <tr key={o.id}>
                      <td className="py-2.5 pr-3 font-mono font-medium">{o.id}</td>
                      <td className="py-2.5 pr-3 font-mono text-ink-secondary">{o.node_id}</td>
                      <td className="py-2.5 pr-3">
                        <StatusPill status={o.state} />
                      </td>
                      <td className="py-2.5 pr-3 text-ink-muted">{formatDateTime(o.created_at)}</td>
                      <td className="py-2.5 pr-3 text-ink-muted">{formatDateTime(o.replayed_at)}</td>
                      <td className="py-2.5 font-mono text-[11px]">{o.receipt_code ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}

      {/* Event detail drawer */}
      {selectedEvent && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={() => setSelectedEvent(null)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Event details"
            className="relative z-10 flex h-full w-full max-w-lg flex-col overflow-y-auto border-l border-line bg-surface shadow-xl"
          >
            <div className="sticky top-0 flex items-start justify-between border-b border-line bg-surface px-5 py-4">
              <div>
                <div className="font-mono text-xs text-ink-muted">{selectedEvent.id}</div>
                <h2 className="text-base font-semibold text-ink">{selectedEvent.segment_name}</h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                className="rounded p-1 text-ink-muted hover:bg-surface-muted"
                aria-label="Close event drawer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4 p-5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <LevelBadge level={selectedEvent.alert_level} sensorFault={selectedEvent.sensor_fault} />
                {selectedEvent.level_2_active && selectedEvent.alert_level === 3 && (
                  <span className="rounded border border-orange-200 bg-orange-50 px-2 py-0.5 text-[11px] font-medium text-orange-900">
                    Additive: L2 roadside alarm active
                  </span>
                )}
                <StatusPill status={selectedEvent.event_status} />
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-lg border border-line bg-surface-muted p-3.5">
                <div>
                  <div className="text-ink-muted">Anonymous ID</div>
                  <div className="mt-0.5 font-mono font-semibold">{selectedEvent.anon_vehicle_id}</div>
                </div>
                <div>
                  <div className="text-ink-muted">Measured / Limit</div>
                  <div className="mt-0.5 font-mono font-semibold">
                    {selectedEvent.speed_kmh !== null
                      ? `${selectedEvent.speed_kmh.toFixed(1)} / ${selectedEvent.speed_limit_kmh.toFixed(0)} km/h`
                      : 'NO READING (FAULT)'}
                  </div>
                </div>
                <div>
                  <div className="text-ink-muted">Gate A–B Separation</div>
                  <div className="mt-0.5 font-mono">{selectedEvent.gate_distance_m} m</div>
                </div>
                <div>
                  <div className="text-ink-muted">Gate Elapsed Time</div>
                  <div className="mt-0.5 font-mono">
                    {selectedEvent.elapsed_ms !== null ? `${selectedEvent.elapsed_ms.toFixed(1)} ms` : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-ink-muted">Response-Check ({selectedEvent.response_check_distance_m} m)</div>
                  <div className="mt-0.5 font-mono">
                    {selectedEvent.response_check_speed_kmh !== null
                      ? `${selectedEvent.response_check_speed_kmh.toFixed(1)} km/h (${selectedEvent.ignored_warning ? 'IGNORED' : 'SLOWED'})`
                      : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-ink-muted">LED Board Text</div>
                  <div className="mt-0.5 font-mono text-[11px]">{selectedEvent.board_message}</div>
                </div>
              </div>

              {selectedEvent.factors.components && (
                <div className="rounded-lg border border-line p-3.5">
                  <h3 className="mb-2 font-semibold text-ink">Risk Score Breakdown (Prototype)</h3>
                  <div className="space-y-1.5">
                    {Object.entries(selectedEvent.factors.components).map(([key, val]) => (
                      <div key={key} className="flex items-center justify-between font-mono">
                        <span className="capitalize text-ink-secondary">{key}</span>
                        <span>
                          {val.toFixed(1)} → +{selectedEvent.factors.weighted?.[key]?.toFixed(2) ?? '0.00'}
                        </span>
                      </div>
                    ))}
                    <div className="mt-2 flex items-center justify-between border-t border-line pt-2 font-mono font-semibold">
                      <span>Total Score</span>
                      <span>
                        {selectedEvent.risk_score?.toFixed(1) ?? '—'} / 100 ({selectedEvent.risk_label})
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <h3 className="mb-2 font-semibold text-ink">State Machine Transitions</h3>
                <ol className="space-y-2">
                  {selectedEvent.level_transitions.map((tr, i) => (
                    <li key={`${tr.stage}-${i}`} className="rounded-md border border-line bg-white p-2.5">
                      <div className="flex items-center justify-between font-medium text-ink">
                        <span className="capitalize">{tr.stage.replace(/_/g, ' ')}</span>
                        <span className="font-mono text-[11px] text-ink-muted">L{tr.level}</span>
                      </div>
                      <p className="mt-1 text-ink-secondary">{tr.reason}</p>
                    </li>
                  ))}
                </ol>
              </div>

              {selectedEvent.buzzer_suppressed_reason && (
                <DisclosureCallout tone="slate">
                  <strong>Buzzer suppressed:</strong> {selectedEvent.buzzer_suppressed_reason}
                </DisclosureCallout>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
