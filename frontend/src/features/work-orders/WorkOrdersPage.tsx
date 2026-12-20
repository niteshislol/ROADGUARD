import { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import type { SegmentSummary, WorkOrderRecord, WorkOrderStatus } from '@/types/api';
import {
  DisclosureCallout,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  Panel,
  StatusPill,
} from '@/components/ui';

const STATUS_OPTIONS: WorkOrderStatus[] = [
  'Draft',
  'Awaiting Authority Review',
  'Approved for Planning',
  'Completed',
  'Rejected',
];

const TREATMENT_OPTIONS = [
  'Rumble strips + speed breaker (subject to engineering approval)',
  'Improved solar street lighting & retro-reflective signage',
  'Reflective chevron markings & vegetation/visibility clearance',
  'Warning sign relocation & reflective road markings',
  'Advance warning sign relocation & transverse rumble strips',
];

export function WorkOrdersPage({
  refreshToken,
  onDataChanged,
}: {
  refreshToken: number;
  onDataChanged: () => void;
}) {
  const [orders, setOrders] = useState<WorkOrderRecord[]>([]);
  const [segments, setSegments] = useState<SegmentSummary[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // Create form
  const [newSegId, setNewSegId] = useState('seg-village-xing');
  const [newTreatment, setNewTreatment] = useState('');
  const [newNotes, setNewNotes] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [woRes, segRes] = await Promise.all([
        api.workOrders(statusFilter || undefined),
        api.segments(),
      ]);
      setOrders(woRes.items);
      setSegments(segRes.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load work orders.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load, refreshToken]);

  const handleCreate = async () => {
    setCreating(true);
    setError(null);
    try {
      await api.createWorkOrder({
        segment_id: newSegId,
        proposed_treatment: newTreatment || undefined,
        review_notes: newNotes || undefined,
      });
      setNewTreatment('');
      setNewNotes('');
      await load();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate work order.');
    } finally {
      setCreating(false);
    }
  };

  const handleStatusChange = async (id: string, status: WorkOrderStatus) => {
    setError(null);
    try {
      await api.updateWorkOrder(id, { status });
      await load();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update work order status.');
    }
  };

  if (loading && orders.length === 0) return <LoadingState />;

  return (
    <div>
      <PageHeader
        title="Intervention Work Orders"
        description="Convert repeated synthetic risks into evidence-backed road-treatment planning drafts for road-authority review."
      />

      <div className="mb-5">
        <DisclosureCallout tone="amber">
          <strong>Planning &amp; review workflow only:</strong> ROADGUARD AI does{' '}
          <strong>not</strong> authorise construction, speed breakers, or roadside hardware
          installation. Physical treatments require engineering surveys and statutory PWD /
          panchayat approvals.
        </DisclosureCallout>
      </div>

      {error && (
        <div className="mb-4">
          <ErrorState message={error} onRetry={() => void load()} />
        </div>
      )}

      {/* Generate Work Order Card */}
      <Panel
        title="Generate Evidence-Backed Work Order Draft"
        subtitle="Pulls synthetic violation counts, P85 speed (when ≥ 5 samples exist), and rule-based treatment rationale."
        className="mb-6"
      >
        <div className="grid grid-cols-1 gap-3 text-xs md:grid-cols-12">
          <label className="block md:col-span-3">
            <span className="font-medium text-ink-secondary">Segment</span>
            <select
              value={newSegId}
              onChange={(e) => setNewSegId(e.target.value)}
              className="mt-1 w-full rounded-md border border-line px-2.5 py-2"
            >
              {segments.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.l2_l3_count} L2/L3 alerts)
                </option>
              ))}
            </select>
          </label>
          <label className="block md:col-span-4">
            <span className="font-medium text-ink-secondary">Treatment override (optional)</span>
            <select
              value={newTreatment}
              onChange={(e) => setNewTreatment(e.target.value)}
              className="mt-1 w-full rounded-md border border-line px-2.5 py-2"
            >
              <option value="">Auto-recommend by rule engine</option>
              {TREATMENT_OPTIONS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <label className="block md:col-span-3">
            <span className="font-medium text-ink-secondary">Review notes (optional)</span>
            <input
              type="text"
              placeholder="Placement / sightline note…"
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              className="mt-1 w-full rounded-md border border-line px-2.5 py-2"
            />
          </label>
          <div className="flex items-end md:col-span-2">
            <button
              type="button"
              disabled={creating}
              onClick={() => void handleCreate()}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-action px-3 py-2 text-xs font-semibold text-white hover:bg-action-hover disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              {creating ? 'Generating…' : 'Generate Draft'}
            </button>
          </div>
        </div>
      </Panel>

      {/* Work Order List */}
      <Panel
        title={`Work Orders (${orders.length})`}
        action={
          <select
            aria-label="Filter work orders by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-md border border-line bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="">All statuses</option>
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        }
      >
        {orders.length === 0 ? (
          <EmptyState
            title="No work orders match this filter"
            description="Generate a draft from synthetic segment alerts above."
          />
        ) : (
          <div className="space-y-4">
            {orders.map((wo) => (
              <article
                key={wo.id}
                className="rounded-lg border border-line bg-surface p-4 text-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-medium text-ink-muted">{wo.id}</span>
                      <StatusPill status={wo.status} />
                      <span className="text-[11px] text-ink-muted">{formatDateTime(wo.created_at)}</span>
                    </div>
                    <h3 className="mt-1 text-sm font-semibold text-ink">{wo.title}</h3>
                    <p className="mt-0.5 font-medium text-action">{wo.proposed_treatment}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="sr-only" htmlFor={`status-${wo.id}`}>
                      Update status for {wo.id}
                    </label>
                    <select
                      id={`status-${wo.id}`}
                      value={wo.status}
                      onChange={(e) => void handleStatusChange(wo.id, e.target.value as WorkOrderStatus)}
                      className="rounded-md border border-line bg-white px-2.5 py-1.5 text-xs font-medium"
                    >
                      {STATUS_OPTIONS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <p className="mt-2.5 leading-relaxed text-ink-secondary">{wo.rationale}</p>

                <div className="mt-3 grid grid-cols-1 gap-2 rounded-md border border-line bg-surface-muted p-3 sm:grid-cols-3">
                  <div>
                    <span className="text-ink-muted">Synthetic violations:</span>{' '}
                    <strong className="font-mono">{wo.violation_count}</strong>
                  </div>
                  <div>
                    <span className="text-ink-muted">P85 speed:</span>{' '}
                    <strong className="font-mono">
                      {wo.p85_speed_kmh !== null ? `${wo.p85_speed_kmh.toFixed(1)} km/h` : 'Insufficient samples (<5)'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-ink-muted">Peak period:</span>{' '}
                    <strong>{wo.peak_period}</strong>
                  </div>
                </div>

                {wo.review_notes && (
                  <p className="mt-2.5 text-[11px] text-amber-900">
                    <strong>Review / placement note:</strong> {wo.review_notes}
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}
