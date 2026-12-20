import { useCallback, useEffect, useState } from 'react';
import { Save, X } from 'lucide-react';
import { api } from '@/lib/api';
import { GEOMETRY_LABELS, formatDateTime, riskColorHex } from '@/lib/format';
import type { GeometryType, SegmentSummary, VehicleEventRecord } from '@/types/api';
import {
  ErrorState,
  LevelBadge,
  LoadingState,
  PageHeader,
  Panel,
  StatusPill,
} from '@/components/ui';

export function SegmentsPage({
  refreshToken,
  onDataChanged,
}: {
  refreshToken: number;
  onDataChanged: () => void;
}) {
  const [segments, setSegments] = useState<SegmentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<{
    segment: SegmentSummary;
    events: VehicleEventRecord[];
    work_orders: Array<{ id: string; title: string; status: string; proposed_treatment: string }>;
  } | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Editable form state for drawer
  const [editLimit, setEditLimit] = useState(40);
  const [editVis, setEditVis] = useState(70);
  const [editNearMiss, setEditNearMiss] = useState(0);
  const [editGeom, setEditGeom] = useState<GeometryType>('village_crossing');
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.segments();
      setSegments(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load segments.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadList();
  }, [loadList, refreshToken]);

  const openSegment = async (id: string) => {
    setSelectedId(id);
    setDetailLoading(true);
    setSaveMsg(null);
    try {
      const res = await api.segmentDetail(id);
      setDetail(res);
      setEditLimit(res.segment.speed_limit_kmh);
      setEditVis(res.segment.default_visibility_pct);
      setEditNearMiss(res.segment.near_miss_count);
      setEditGeom(res.segment.geometry_type);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load segment details.');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSave = async () => {
    if (!selectedId) return;
    setSaving(true);
    setSaveMsg(null);
    try {
      await api.updateSegment(selectedId, {
        speed_limit_kmh: editLimit,
        default_visibility_pct: editVis,
        near_miss_count: editNearMiss,
        geometry_type: editGeom,
      });
      await loadList();
      await openSegment(selectedId);
      setSaveMsg('Demo segment configuration saved.');
      onDataChanged();
    } catch (err) {
      setSaveMsg(err instanceof Error ? err.message : 'Failed to update segment.');
    } finally {
      setSaving(false);
    }
  };

  if (loading && segments.length === 0) return <LoadingState />;
  if (error && segments.length === 0) return <ErrorState message={error} onRetry={() => void loadList()} />;

  return (
    <div>
      <PageHeader
        title="Monitored Demo Segments"
        description="Illustrative rural-road segments with editable prototype parameters, recent history, and node health."
      />

      {error && (
        <div className="mb-4">
          <ErrorState message={error} onRetry={() => void loadList()} />
        </div>
      )}

      <Panel title={`All Segments (${segments.length})`} subtitle="Select any row to inspect history and edit demo assumptions">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-xs">
            <thead>
              <tr className="border-b border-line text-ink-muted">
                <th className="pb-2.5 pr-3 font-medium">Segment</th>
                <th className="pb-2.5 pr-3 font-medium">Geometry Type</th>
                <th className="pb-2.5 pr-3 font-medium text-right">Limit</th>
                <th className="pb-2.5 pr-3 font-medium text-right">Risk Score</th>
                <th className="pb-2.5 pr-3 font-medium text-right">Visibility</th>
                <th className="pb-2.5 pr-3 font-medium text-right">Near-misses</th>
                <th className="pb-2.5 pr-3 font-medium">Node State</th>
                <th className="pb-2.5 font-medium">Recommended Treatment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {segments.map((seg) => (
                <tr
                  key={seg.id}
                  onClick={() => void openSegment(seg.id)}
                  className={`cursor-pointer transition-colors hover:bg-surface-muted ${
                    selectedId === seg.id ? 'bg-blue-50/60' : ''
                  }`}
                >
                  <td className="py-3 pr-3">
                    <div className="font-semibold text-ink">{seg.name}</div>
                    <div className="text-[11px] text-ink-muted">{seg.corridor}</div>
                  </td>
                  <td className="py-3 pr-3 text-ink-secondary">{GEOMETRY_LABELS[seg.geometry_type]}</td>
                  <td className="py-3 pr-3 text-right font-mono tabular-nums">
                    {seg.speed_limit_kmh.toFixed(0)} km/h
                  </td>
                  <td
                    className="py-3 pr-3 text-right font-mono font-semibold tabular-nums"
                    style={{ color: riskColorHex(seg.risk_score) }}
                  >
                    {seg.risk_score !== null ? seg.risk_score.toFixed(1) : 'CAUTION'}
                  </td>
                  <td className="py-3 pr-3 text-right font-mono tabular-nums">
                    {seg.default_visibility_pct.toFixed(0)}%
                  </td>
                  <td className="py-3 pr-3 text-right font-mono tabular-nums">{seg.near_miss_count}</td>
                  <td className="py-3 pr-3">
                    <StatusPill
                      status={seg.node_sensor_status !== 'ok' ? 'fault' : seg.node_connectivity}
                      label={
                        seg.node_sensor_status !== 'ok'
                          ? `${seg.node_code} fault`
                          : `${seg.node_code} ${seg.node_connectivity}`
                      }
                    />
                  </td>
                  <td className="max-w-[260px] truncate py-3 text-ink-secondary">
                    {seg.recommended_treatment}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Slide-over detail drawer */}
      {selectedId && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={() => setSelectedId(null)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Segment details"
            className="relative z-10 flex h-full w-full max-w-xl flex-col overflow-y-auto border-l border-line bg-surface shadow-xl"
          >
            <div className="sticky top-0 z-10 flex items-start justify-between border-b border-line bg-surface px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-ink">
                  {detail?.segment.name ?? 'Loading segment…'}
                </h2>
                <p className="text-xs text-ink-muted">
                  Illustrative coordinates: {detail?.segment.illustrative_lat.toFixed(3)},{' '}
                  {detail?.segment.illustrative_lng.toFixed(3)} (demo only)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="rounded p-1 text-ink-muted hover:bg-surface-muted hover:text-ink"
                aria-label="Close drawer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {detailLoading || !detail ? (
              <div className="p-6">
                <LoadingState message="Loading segment details…" />
              </div>
            ) : (
              <div className="space-y-5 p-5">
                <div className="rounded-md border border-line bg-surface-muted p-3.5 text-xs text-ink-secondary">
                  {detail.segment.notes}
                </div>

                {/* Editable demo config */}
                <div className="rounded-lg border border-line p-4">
                  <h3 className="text-sm font-semibold text-ink">Editable Demo Configuration</h3>
                  <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                    <label className="block">
                      <span className="font-medium text-ink-secondary">Speed limit (km/h)</span>
                      <input
                        type="number"
                        min={15}
                        max={120}
                        value={editLimit}
                        onChange={(e) => setEditLimit(Number(e.target.value))}
                        className="mt-1 w-full rounded-md border border-line px-2.5 py-1.5 font-mono"
                      />
                    </label>
                    <label className="block">
                      <span className="font-medium text-ink-secondary">Geometry type</span>
                      <select
                        value={editGeom}
                        onChange={(e) => setEditGeom(e.target.value as GeometryType)}
                        className="mt-1 w-full rounded-md border border-line px-2.5 py-1.5"
                      >
                        {Object.entries(GEOMETRY_LABELS).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block">
                      <span className="font-medium text-ink-secondary">Default visibility (%)</span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={editVis}
                        onChange={(e) => setEditVis(Number(e.target.value))}
                        className="mt-1 w-full rounded-md border border-line px-2.5 py-1.5 font-mono"
                      />
                    </label>
                    <label className="block">
                      <span className="font-medium text-ink-secondary">Recent near-misses</span>
                      <input
                        type="number"
                        min={0}
                        max={20}
                        value={editNearMiss}
                        onChange={(e) => setEditNearMiss(Number(e.target.value))}
                        className="mt-1 w-full rounded-md border border-line px-2.5 py-1.5 font-mono"
                      />
                    </label>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="text-xs text-ink-muted">{saveMsg ?? ''}</span>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSave()}
                      className="inline-flex items-center gap-1.5 rounded-md bg-action px-3 py-1.5 text-xs font-medium text-white hover:bg-action-hover disabled:opacity-50"
                    >
                      <Save className="h-3.5 w-3.5" aria-hidden="true" />
                      {saving ? 'Saving…' : 'Save changes'}
                    </button>
                  </div>
                </div>

                {/* Recent Event History */}
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-ink">
                    Event History ({detail.events.length})
                  </h3>
                  <ul className="divide-y divide-line rounded-lg border border-line">
                    {detail.events.length === 0 ? (
                      <li className="p-4 text-xs text-ink-muted">No synthetic events yet for this segment.</li>
                    ) : (
                      detail.events.slice(0, 12).map((evt) => (
                        <li key={evt.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                          <div>
                            <div className="font-medium text-ink">{evt.scenario_name}</div>
                            <div className="font-mono text-[11px] text-ink-muted">
                              {formatDateTime(evt.event_time)} ·{' '}
                              {evt.speed_kmh !== null ? `${evt.speed_kmh.toFixed(0)} km/h` : 'NO READING'}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold tabular-nums text-ink-secondary">
                              {evt.risk_score !== null ? evt.risk_score.toFixed(1) : '—'}
                            </span>
                            <LevelBadge level={evt.alert_level} sensorFault={evt.sensor_fault} />
                          </div>
                        </li>
                      ))
                    )}
                  </ul>
                </div>

                {/* Related Work Orders */}
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-ink">
                    Related Work Orders ({detail.work_orders.length})
                  </h3>
                  {detail.work_orders.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-line-strong p-3 text-xs text-ink-muted">
                      No work orders drafted for this segment yet.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {detail.work_orders.map((wo) => (
                        <li key={wo.id} className="rounded-lg border border-line p-3 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-ink">{wo.title}</span>
                            <StatusPill status={wo.status} />
                          </div>
                          <p className="mt-1 text-ink-secondary">{wo.proposed_treatment}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
