import { useCallback, useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { api } from '@/lib/api';
import type { AppSettingsMap, GeometryType } from '@/types/api';
import { GEOMETRY_LABELS } from '@/lib/format';
import {
  DisclosureCallout,
  ErrorState,
  LoadingState,
  PageHeader,
  Panel,
} from '@/components/ui';

export function SettingsPage({ onDataChanged }: { onDataChanged: () => void }) {
  const [settings, setSettings] = useState<AppSettingsMap | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.settings();
      setSettings(res.settings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async () => {
    if (!settings) return;
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      const res = await api.updateSettings({
        weights: settings.weights,
        geometry_risk: settings.geometry_risk,
        thresholds: settings.thresholds,
        history_norm_count: settings.history_norm_count,
        history_window_days: settings.history_window_days,
        repeat_l2_count: settings.repeat_l2_count,
        repeat_l2_window_min: settings.repeat_l2_window_min,
        buzzer_cooldown_sec: settings.buzzer_cooldown_sec,
        quiet_hours: settings.quiet_hours,
        gate_distance_m: settings.gate_distance_m,
        response_check_distance_m: settings.response_check_distance_m,
      });
      setSettings(res.settings);
      setSavedMsg('Prototype assumptions saved and applied to future simulations.');
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  if (loading && !settings) return <LoadingState />;
  if (error && !settings) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!settings) return null;

  const weightSum = Object.values(settings.weights).reduce((a, b) => a + b, 0);

  return (
    <div>
      <PageHeader
        title="Methodology & Prototype Settings"
        description="Transparent, editable prototype assumptions governing the Road Risk Score, alert state machine, cooldowns, and sensor layout."
        actions={
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 rounded-md bg-action px-4 py-1.5 text-xs font-semibold text-white hover:bg-action-hover disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            {saving ? 'Saving…' : 'Save Assumptions'}
          </button>
        }
      />

      <div className="mb-5">
        <DisclosureCallout tone="amber">
          <strong>Important scientific disclaimer:</strong> All weights, geometry lookup values,
          thresholds, cooldown intervals, and repeat-event windows below are editable{' '}
          <strong>prototype assumptions</strong> — NOT scientifically validated crash-prediction
          coefficients.
        </DisclosureCallout>
      </div>

      {error && (
        <div className="mb-4">
          <ErrorState message={error} />
        </div>
      )}
      {savedMsg && (
        <div className="mb-4 rounded-md border border-green-200 bg-green-50 px-3.5 py-2 text-xs text-green-900">
          {savedMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Panel
          title="Risk Score Formula & Weights"
          subtitle="R = wS·S + wG·G + wV·V + wP·P + wH·H (rounded to 1 decimal, clamped 0–100)"
        >
          <div className="mb-4 rounded-md border border-line bg-surface-muted p-3 text-xs leading-relaxed text-ink-secondary">
            <div className="font-mono text-[11px] font-semibold text-ink">
              S = clamp((((speed / limit) − 1) / 0.5) × 100, 0, 100)
            </div>
            <div className="mt-1 font-mono text-[11px]">
              V = 100 − visibility_% · P = 100 (pedestrian/animal) else 0 · H = clamp((near_misses / norm) × 100, 0, 100)
            </div>
            <div className="mt-2 border-t border-line pt-2 text-[11px]">
              <strong>Worked example:</strong> Village crossing (G=60), 78 vs 40 km/h (S=100),
              visibility 20% (V=80), pedestrian (P=100), 2 near-misses (H≈66.7) →{' '}
              <strong className="font-mono text-alarm">30 + 15 + 12 + 15 + 10 = 82.0 HIGH RISK</strong>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            {([
              ['speed', 'Speed risk weight (S)'],
              ['geometry', 'Geometry risk weight (G)'],
              ['visibility', 'Visibility risk weight (V)'],
              ['vru', 'Vulnerable road user weight (P)'],
              ['history', 'History near-miss weight (H)'],
            ] as const).map(([key, label]) => (
              <label key={key} className="flex items-center justify-between gap-4">
                <span className="font-medium text-ink-secondary">{label}</span>
                <input
                  type="number"
                  step={0.05}
                  min={0}
                  max={1}
                  value={settings.weights[key]}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      weights: { ...settings.weights, [key]: Number(e.target.value) },
                    })
                  }
                  className="w-24 rounded-md border border-line px-2.5 py-1.5 text-right font-mono"
                />
              </label>
            ))}
            <div className="flex items-center justify-between border-t border-line pt-2 font-mono text-xs">
              <span>Sum of weights</span>
              <span className={Math.abs(weightSum - 1) > 0.01 ? 'font-semibold text-amber-700' : 'font-semibold text-healthy'}>
                {weightSum.toFixed(2)} {Math.abs(weightSum - 1) > 0.01 ? '(recommended: 1.00)' : '(OK)'}
              </span>
            </div>
          </div>
        </Panel>

        <Panel
          title="Geometry Lookup & Alert Thresholds"
          subtitle="Prototype assumptions driving Level 0–3 transitions"
        >
          <div className="space-y-3 text-xs">
            {(Object.keys(GEOMETRY_LABELS) as GeometryType[]).map((g) => (
              <label key={g} className="flex items-center justify-between gap-4">
                <span className="font-medium text-ink-secondary">{GEOMETRY_LABELS[g]} (G)</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={settings.geometry_risk[g] ?? 0}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      geometry_risk: { ...settings.geometry_risk, [g]: Number(e.target.value) },
                    })
                  }
                  className="w-24 rounded-md border border-line px-2.5 py-1.5 text-right font-mono"
                />
              </label>
            ))}
            <div className="border-t border-line pt-3" />
            <label className="flex items-center justify-between gap-4">
              <span className="font-medium text-ink-secondary">Level 1 Advisory min score</span>
              <input
                type="number"
                min={1}
                max={90}
                value={settings.thresholds.advisory_min}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    thresholds: { ...settings.thresholds, advisory_min: Number(e.target.value) },
                  })
                }
                className="w-24 rounded-md border border-line px-2.5 py-1.5 text-right font-mono"
              />
            </label>
            <label className="flex items-center justify-between gap-4">
              <span className="font-medium text-ink-secondary">Level 2 Alarm min score</span>
              <input
                type="number"
                min={10}
                max={100}
                value={settings.thresholds.alarm_min}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    thresholds: { ...settings.thresholds, alarm_min: Number(e.target.value) },
                  })
                }
                className="w-24 rounded-md border border-line px-2.5 py-1.5 text-right font-mono"
              />
            </label>
            <label className="flex items-center justify-between gap-4">
              <span className="font-medium text-ink-secondary">Extreme speed multiplier (L3)</span>
              <input
                type="number"
                step={0.1}
                min={1.1}
                max={3.0}
                value={settings.thresholds.extreme_speed_ratio}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    thresholds: { ...settings.thresholds, extreme_speed_ratio: Number(e.target.value) },
                  })
                }
                className="w-24 rounded-md border border-line px-2.5 py-1.5 text-right font-mono"
              />
            </label>
          </div>
        </Panel>

        <Panel
          title="Escalation, Buzzer Cooldown & Quiet Hours"
          subtitle="Prevent alert fatigue while keeping additive Level 2 visual warnings active"
        >
          <div className="space-y-3 text-xs">
            <label className="flex items-center justify-between gap-4">
              <span className="font-medium text-ink-secondary">Near-miss normalisation count (H=100)</span>
              <input
                type="number"
                min={1}
                max={50}
                value={settings.history_norm_count}
                onChange={(e) => setSettings({ ...settings, history_norm_count: Number(e.target.value) })}
                className="w-24 rounded-md border border-line px-2.5 py-1.5 text-right font-mono"
              />
            </label>
            <label className="flex items-center justify-between gap-4">
              <span className="font-medium text-ink-secondary">Repeat L2 count for L3 escalation</span>
              <input
                type="number"
                min={1}
                max={20}
                value={settings.repeat_l2_count}
                onChange={(e) => setSettings({ ...settings, repeat_l2_count: Number(e.target.value) })}
                className="w-24 rounded-md border border-line px-2.5 py-1.5 text-right font-mono"
              />
            </label>
            <label className="flex items-center justify-between gap-4">
              <span className="font-medium text-ink-secondary">Repeat L2 rolling window (minutes)</span>
              <input
                type="number"
                min={1}
                max={120}
                value={settings.repeat_l2_window_min}
                onChange={(e) => setSettings({ ...settings, repeat_l2_window_min: Number(e.target.value) })}
                className="w-24 rounded-md border border-line px-2.5 py-1.5 text-right font-mono"
              />
            </label>
            <label className="flex items-center justify-between gap-4">
              <span className="font-medium text-ink-secondary">Buzzer cooldown (seconds)</span>
              <input
                type="number"
                min={0}
                max={600}
                value={settings.buzzer_cooldown_sec}
                onChange={(e) => setSettings({ ...settings, buzzer_cooldown_sec: Number(e.target.value) })}
                className="w-24 rounded-md border border-line px-2.5 py-1.5 text-right font-mono"
              />
            </label>
            <div className="border-t border-line pt-3">
              <label className="inline-flex items-center gap-2 font-medium text-ink">
                <input
                  type="checkbox"
                  checked={settings.quiet_hours.enabled}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      quiet_hours: { ...settings.quiet_hours, enabled: e.target.checked },
                    })
                  }
                  className="accent-action"
                />
                Enable quiet hours (suppress buzzer only; strobe stays active)
              </label>
              <div className="mt-2 flex items-center gap-3">
                <label className="flex items-center gap-1.5">
                  <span className="text-ink-muted">From hour</span>
                  <input
                    type="number"
                    min={0}
                    max={23}
                    value={settings.quiet_hours.start_hour}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        quiet_hours: { ...settings.quiet_hours, start_hour: Number(e.target.value) },
                      })
                    }
                    className="w-16 rounded border border-line px-2 py-1 font-mono"
                  />
                </label>
                <label className="flex items-center gap-1.5">
                  <span className="text-ink-muted">To hour</span>
                  <input
                    type="number"
                    min={0}
                    max={23}
                    value={settings.quiet_hours.end_hour}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        quiet_hours: { ...settings.quiet_hours, end_hour: Number(e.target.value) },
                      })
                    }
                    className="w-16 rounded border border-line px-2 py-1 font-mono"
                  />
                </label>
              </div>
            </div>
          </div>
        </Panel>

        <Panel
          title="Sensor Layout Geometry (Conceptual)"
          subtitle="Close speed-measurement pair vs separate downstream response-check sensor"
        >
          <div className="space-y-3 text-xs">
            <label className="flex items-center justify-between gap-4">
              <span className="font-medium text-ink-secondary">Close Gate A–B separation (m)</span>
              <input
                type="number"
                step={0.5}
                min={2}
                max={30}
                value={settings.gate_distance_m}
                onChange={(e) => setSettings({ ...settings, gate_distance_m: Number(e.target.value) })}
                className="w-24 rounded-md border border-line px-2.5 py-1.5 text-right font-mono"
              />
            </label>
            <label className="flex items-center justify-between gap-4">
              <span className="font-medium text-ink-secondary">Response-check distance (100–150 m)</span>
              <input
                type="number"
                step={5}
                min={100}
                max={150}
                value={settings.response_check_distance_m}
                onChange={(e) =>
                  setSettings({ ...settings, response_check_distance_m: Number(e.target.value) })
                }
                className="w-24 rounded-md border border-line px-2.5 py-1.5 text-right font-mono"
              />
            </label>
            <div className="rounded-md border border-line bg-surface-muted p-3 text-[11px] leading-relaxed text-ink-secondary">
              The downstream response-check point sits 100–150 m past the warning sign to check
              whether the vehicle slowed after reading the advisory. It is deliberately separated
              from the close Gate A/B speed-measurement pair.
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}
