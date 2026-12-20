import { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Printer } from 'lucide-react';
import { api } from '@/lib/api';
import type { EvidenceSummaryResponse } from '@/types/api';
import {
  DisclosureCallout,
  ErrorState,
  LoadingState,
  PageHeader,
  Panel,
} from '@/components/ui';

export function EvidencePage({ refreshToken }: { refreshToken: number }) {
  const [data, setData] = useState<EvidenceSummaryResponse | null>(null);
  const [segFilter, setSegFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.evidenceSummary(segFilter || undefined);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load evidence cohorts.');
    } finally {
      setLoading(false);
    }
  }, [segFilter]);

  useEffect(() => {
    void load();
  }, [load, refreshToken]);

  if (loading && !data) return <LoadingState />;
  if (error && !data) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!data) return null;

  const { aggregate } = data;
  const chartData = data.comparisons.map((c) => ({
    segment: c.segment_name.replace(' Crossing', '').replace(' Blind Curve', '').replace(' Steep Descent', ''),
    baselineMean: c.baseline.mean_kmh,
    interventionMean: c.intervention.mean_kmh,
    baselineP85: c.baseline.p85_kmh,
    interventionP85: c.intervention.p85_kmh,
  }));

  return (
    <div>
      <PageHeader
        title="Evidence Mode (Synthetic Cohorts)"
        description="Compare Baseline (warnings OFF) versus Intervention (warnings ON) speed distributions using seeded synthetic cohorts."
        actions={
          <div className="no-print flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter evidence by segment"
              value={segFilter}
              onChange={(e) => setSegFilter(e.target.value)}
              className="rounded-md border border-line bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="">All seeded segments</option>
              <option value="seg-village-xing">Kaveri Village Crossing</option>
              <option value="seg-blind-curve">Nandi Bend Blind Curve</option>
              <option value="seg-steep-descent">Banyan Ghat Steep Descent</option>
            </select>
            <a
              href={api.evidenceCsvUrl(segFilter || undefined)}
              className="inline-flex items-center gap-1.5 rounded-md border border-line bg-white px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export CSV
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-md bg-navy-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-navy-800"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              Print Report
            </button>
          </div>
        }
      />

      <div className="mb-5">
        <DisclosureCallout tone="amber">
          {data.disclaimer}
        </DisclosureCallout>
      </div>

      {/* Aggregate KPI Comparison */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-line bg-surface p-4">
          <div className="text-xs text-ink-muted">Synthetic Sample Size</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-ink">
            {aggregate.baseline.sample_count} vs {aggregate.intervention.sample_count}
          </div>
          <div className="mt-0.5 text-[11px] text-ink-muted">Baseline vs Intervention passes</div>
        </div>
        <div className="rounded-lg border border-line bg-surface p-4">
          <div className="text-xs text-ink-muted">Average Speed (Mean)</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-ink">
            {aggregate.baseline.mean_kmh.toFixed(1)} → {aggregate.intervention.mean_kmh.toFixed(1)}
            <span className="ml-1 text-xs font-normal text-ink-muted">km/h</span>
          </div>
          <div className="mt-0.5 font-mono text-xs font-semibold text-action">
            {aggregate.change_pct.mean !== null ? `${aggregate.change_pct.mean > 0 ? '+' : ''}${aggregate.change_pct.mean}%` : '—'} (synthetic)
          </div>
        </div>
        <div className="rounded-lg border border-line bg-surface p-4">
          <div className="text-xs text-ink-muted">Median Speed</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-ink">
            {aggregate.baseline.median_kmh.toFixed(1)} → {aggregate.intervention.median_kmh.toFixed(1)}
            <span className="ml-1 text-xs font-normal text-ink-muted">km/h</span>
          </div>
          <div className="mt-0.5 font-mono text-xs font-semibold text-action">
            {aggregate.change_pct.median !== null ? `${aggregate.change_pct.median > 0 ? '+' : ''}${aggregate.change_pct.median}%` : '—'} (synthetic)
          </div>
        </div>
        <div className="rounded-lg border border-line bg-surface p-4">
          <div className="text-xs text-ink-muted">85th-Percentile Speed (P85)</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-ink">
            {aggregate.baseline.p85_kmh.toFixed(1)} → {aggregate.intervention.p85_kmh.toFixed(1)}
            <span className="ml-1 text-xs font-normal text-ink-muted">km/h</span>
          </div>
          <div className="mt-0.5 font-mono text-xs font-semibold text-action">
            {aggregate.change_pct.p85 !== null ? `${aggregate.change_pct.p85 > 0 ? '+' : ''}${aggregate.change_pct.p85}%` : '—'} (synthetic)
          </div>
        </div>
      </div>

      <div className="mb-6">
        <Panel
          title="Before vs After Speeds (SYNTHETIC COHORTS)"
          subtitle="Formula: percent_change = ((intervention_metric - baseline_metric) / baseline_metric) × 100"
        >
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="segment" tick={{ fontSize: 12, fill: '#334155' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} unit=" km/h" />
                <Tooltip
                  contentStyle={{ borderRadius: '6px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="baselineMean" name="Baseline Mean (OFF)" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="interventionMean" name="Intervention Mean (ON)" fill="#1d4ed8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="baselineP85" name="Baseline P85 (OFF)" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                <Bar dataKey="interventionP85" name="Intervention P85 (ON)" fill="#0f766e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <Panel title="Per-Segment Cohort Breakdown (SYNTHETIC)">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead>
              <tr className="border-b border-line text-ink-muted">
                <th className="pb-2.5 pr-3 font-medium">Segment</th>
                <th className="pb-2.5 pr-3 font-medium text-right">Limit</th>
                <th className="pb-2.5 pr-3 font-medium text-right">n (Off/On)</th>
                <th className="pb-2.5 pr-3 font-medium text-right">Mean (Off → On)</th>
                <th className="pb-2.5 pr-3 font-medium text-right">Median (Off → On)</th>
                <th className="pb-2.5 pr-3 font-medium text-right">P85 (Off → On)</th>
                <th className="pb-2.5 font-medium text-right">P85 Δ%</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.comparisons.map((c) => (
                <tr key={c.segment_id}>
                  <td className="py-2.5 pr-3 font-semibold text-ink">{c.segment_name}</td>
                  <td className="py-2.5 pr-3 text-right font-mono">{c.speed_limit_kmh} km/h</td>
                  <td className="py-2.5 pr-3 text-right font-mono">
                    {c.baseline.sample_count} / {c.intervention.sample_count}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                    {c.baseline.mean_kmh.toFixed(1)} → {c.intervention.mean_kmh.toFixed(1)}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                    {c.baseline.median_kmh.toFixed(1)} → {c.intervention.median_kmh.toFixed(1)}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                    {c.baseline.p85_kmh.toFixed(1)} → {c.intervention.p85_kmh.toFixed(1)}
                  </td>
                  <td className="py-2.5 text-right font-mono font-semibold text-action">
                    {c.change_pct.p85 !== null ? `${c.change_pct.p85}%` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 font-mono text-[11px] text-ink-muted">{data.formula}</p>
      </Panel>
    </div>
  );
}
