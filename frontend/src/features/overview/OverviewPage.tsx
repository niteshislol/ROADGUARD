import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Box,
  ClipboardCheck,
  Gauge,
  MapPin,
  RefreshCw,
  ShieldAlert,
  Siren,
} from 'lucide-react';
import { api } from '@/lib/api';
import { riskColorHex } from '@/lib/format';
import type { OverviewResponse, RouteKey } from '@/types/api';
import {
  EmptyState,
  ErrorState,
  LevelBadge,
  LoadingState,
  SyntheticBadge,
} from '@/components/ui';

export function OverviewPage({
  onNavigate,
  refreshToken,
}: {
  onNavigate: (route: RouteKey) => void;
  refreshToken: number;
}) {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.overview(24);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshToken]);

  if (loading && !data) return <LoadingState />;
  if (error && !data) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!data) return null;

  const { kpis } = data;
  const top = data.top_intervention;
  const recentFive = data.recent_events.slice(0, 5);
  const offlineCount = Math.max(0, kpis.total_nodes - kpis.active_nodes);

  return (
    <div className="space-y-6">
      {/* Calm, Judge-Friendly Hero Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-[26px]">
              Road Safety Snapshot
            </h1>
            <SyntheticBadge label="Synthetic demo data" />
          </div>
          <p className="mt-1.5 text-sm text-ink-secondary">
            At-a-glance status of our rural road safety prototype — from live speed warnings to
            evidence-backed engineering proposals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 rounded-md border border-line bg-white px-3 py-2 text-xs font-medium text-ink-secondary hover:bg-surface-muted hover:text-ink"
            title="Refresh live data"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => onNavigate('simulation')}
            className="inline-flex items-center gap-2 rounded-md bg-action px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-action-hover"
          >
            <Box className="h-4 w-4" aria-hidden="true" />
            Open Live 3D Simulation
          </button>
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={() => void load()} />}

      {/* 4 Clean, Spacious KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-line bg-surface p-5">
          <div className="text-xs font-medium text-ink-muted">Roads Monitored</div>
          <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-ink">
            {kpis.monitored_segments}
          </div>
          <div className="mt-1 text-xs text-ink-secondary">Rural crossings &amp; curves</div>
        </div>

        <div className="rounded-xl border border-line bg-surface p-5">
          <div className="text-xs font-medium text-ink-muted">Roadside Nodes Online</div>
          <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-ink">
            {kpis.active_nodes}
            <span className="text-lg font-normal text-ink-muted"> / {kpis.total_nodes}</span>
          </div>
          <div className="mt-1 text-xs text-ink-secondary">
            {offlineCount === 0
              ? 'All demo units connected'
              : `${offlineCount} offline (store-and-forward active)`}
          </div>
        </div>

        <div className="rounded-xl border border-line bg-surface p-5">
          <div className="text-xs font-medium text-ink-muted">High-Risk Locations</div>
          <div
            className={`mt-2 font-mono text-3xl font-semibold tabular-nums ${
              kpis.high_risk_segments > 0 ? 'text-alarm' : 'text-healthy'
            }`}
          >
            {kpis.high_risk_segments}
          </div>
          <div className="mt-1 text-xs text-ink-secondary">Prototype score 70 or higher</div>
        </div>

        <div className="rounded-xl border border-line bg-surface p-5">
          <div className="text-xs font-medium text-ink-muted">Fix Proposals Open</div>
          <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-action">
            {kpis.pending_work_orders}
          </div>
          <div className="mt-1 text-xs text-ink-secondary">Awaiting authority review</div>
        </div>
      </div>

      {/* Plain-English 4-Step Loop Strip */}
      <div className="rounded-xl border border-line bg-navy-900 p-5 text-white">
        <div className="mb-3 text-xs font-medium text-slate-300">
          How ROADGUARD AI closes the safety loop
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: Gauge, label: '1. Measure', text: 'Two close optical gates read approach speed.' },
            { icon: Siren, label: '2. Warn', text: 'Solar LED board + strobe warn the driver locally.' },
            { icon: Bell, label: '3. Escalate', text: 'Extreme/repeat events alert patrol (queued if offline).' },
            { icon: ClipboardCheck, label: '4. Fix', text: 'Evidence drafts road upgrades for authority review.' },
          ].map((step) => {
            const Icon = step.icon;
            return (
              <div key={step.label} className="rounded-lg border border-white/10 bg-white/5 px-3.5 py-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {step.label}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-200">{step.text}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Main Split: Top Priority Action + Clean Risk Ranking */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="flex flex-col justify-between rounded-xl border border-line bg-surface p-6 lg:col-span-5">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-orange-800">
              <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
              Top Priority Location
            </div>

            {top ? (
              <>
                <div className="mt-3 flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-semibold text-ink">{top.segment_name}</h2>
                    <p className="mt-1 text-xs text-ink-secondary">
                      {top.l2_l3_count} high-severity demo alert{top.l2_l3_count === 1 ? '' : 's'} logged
                    </p>
                  </div>
                  <div className="shrink-0 rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-center">
                    <div className="font-mono text-2xl font-bold leading-none tabular-nums text-alarm">
                      {top.risk_score !== null ? top.risk_score.toFixed(1) : '—'}
                    </div>
                    <div className="mt-0.5 text-[10px] font-medium text-orange-800">/ 100</div>
                  </div>
                </div>

                <div className="mt-5 rounded-lg border border-line bg-surface-muted p-4">
                  <div className="text-[11px] font-medium text-ink-muted">
                    Suggested road upgrade (planning only)
                  </div>
                  <p className="mt-1 text-sm font-medium text-ink">
                    {top.recommended_treatment}
                  </p>
                  <p className="mt-1.5 text-[11px] text-ink-muted">
                    Requires road-authority / panchayat engineering approval before any work.
                  </p>
                </div>
              </>
            ) : (
              <div className="mt-4">
                <EmptyState
                  title="No priority location yet"
                  description="Run a scenario in Live 3D Simulation to populate risk rankings."
                />
              </div>
            )}
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onNavigate('simulation')}
              className="inline-flex items-center gap-1.5 rounded-md bg-navy-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-navy-800"
            >
              Simulate in 3D
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('work-orders')}
              className="inline-flex items-center gap-1.5 rounded-md border border-line bg-white px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-muted"
            >
              Review Work Orders
            </button>
          </div>
        </section>

        <section className="rounded-xl border border-line bg-surface p-6 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-ink">Which Roads Need Attention First</h2>
              <p className="text-xs text-ink-muted">
                Ranked by latest prototype risk score (higher = more urgent to review)
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('map')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-action hover:underline"
            >
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              Open map
            </button>
          </div>

          <ul className="space-y-3.5">
            {data.segment_ranking.map((seg) => {
              const isFault = seg.risk_score === null;
              const pct = !isFault ? Math.min(100, Math.max(4, seg.risk_score!)) : 0;
              const statusTag = isFault
                ? 'Sensor check'
                : seg.risk_score! >= 70
                  ? 'High risk'
                  : seg.risk_score! >= 40
                    ? 'Advisory'
                    : 'Normal';
              return (
                <li key={seg.id}>
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <span className="font-medium text-ink">{seg.name}</span>
                      <span className="ml-2 text-xs text-ink-muted">
                        Limit {seg.speed_limit_kmh.toFixed(0)} km/h
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="hidden text-xs text-ink-muted sm:inline">{statusTag}</span>
                      <span
                        className="w-12 text-right font-mono text-sm font-semibold tabular-nums"
                        style={{ color: riskColorHex(seg.risk_score) }}
                      >
                        {!isFault ? seg.risk_score!.toFixed(1) : '—'}
                      </span>
                    </div>
                  </div>
                  <div
                    className={`mt-1.5 h-2 w-full overflow-hidden rounded-full ${
                      isFault ? 'border border-dashed border-slate-300 bg-slate-50' : 'bg-slate-100'
                    }`}
                  >
                    {!isFault && (
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${pct}%`, backgroundColor: riskColorHex(seg.risk_score) }}
                      />
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      {/* Compact Latest Activity (only 5 rows — zero data overload!) */}
      <section className="rounded-xl border border-line bg-surface p-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-ink">Latest Activity</h2>
            <p className="text-xs text-ink-muted">
              Last 5 anonymous synthetic vehicle checks (no number plates or personal data)
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('evidence')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-action hover:underline"
          >
            Evidence Mode
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {recentFive.length === 0 ? (
          <EmptyState
            title="No events recorded yet"
            description="Run a scenario in Live 3D Simulation to see live results here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs text-ink-muted">
                  <th className="pb-2.5 pr-4 font-medium">Location</th>
                  <th className="pb-2.5 pr-4 font-medium">Measured Speed</th>
                  <th className="pb-2.5 pr-4 font-medium">Risk Score</th>
                  <th className="pb-2.5 font-medium">System Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {recentFive.map((evt) => (
                  <tr key={evt.id} className="hover:bg-surface-muted/60">
                    <td className="py-3 pr-4 font-medium text-ink">{evt.segment_name}</td>
                    <td className="py-3 pr-4 font-mono text-xs tabular-nums">
                      {evt.speed_kmh !== null ? (
                        <>
                          <strong className={evt.speed_kmh > evt.speed_limit_kmh ? 'text-alarm' : 'text-ink'}>
                            {evt.speed_kmh.toFixed(0)} km/h
                          </strong>
                          <span className="text-ink-muted"> (limit {evt.speed_limit_kmh.toFixed(0)})</span>
                        </>
                      ) : (
                        <span className="text-ink-muted">No reading (fault check)</span>
                      )}
                    </td>
                    <td
                      className="py-3 pr-4 font-mono text-sm font-semibold tabular-nums"
                      style={{ color: riskColorHex(evt.risk_score) }}
                    >
                      {evt.risk_score !== null ? evt.risk_score.toFixed(1) : '—'}
                    </td>
                    <td className="py-3">
                      <LevelBadge level={evt.alert_level} sensorFault={evt.sensor_fault} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
