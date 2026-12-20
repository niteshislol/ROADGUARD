import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Play,
  RotateCcw,
  Siren,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { api } from '@/lib/api';
import { GEOMETRY_LABELS, formatTimeShort, riskColorHex } from '@/lib/format';
import type {
  ConnectivityMode,
  GeometryType,
  SegmentSummary,
  SimulationPreset,
  SimulationRunResponse,
} from '@/types/api';
import {
  DisclosureCallout,
  ErrorState,
  LevelBadge,
  LoadingState,
  PageHeader,
  Panel,
  StatusPill,
} from '@/components/ui';

const DEFAULT_FORM = {
  segment_id: 'seg-village-xing',
  speed_kmh: 78,
  speed_limit_kmh: 40,
  geometry_type: 'village_crossing' as GeometryType,
  visibility_pct: 20,
  pedestrian_present: true,
  animal_present: false,
  near_miss_count: 2,
  driver_response: 'ignores' as 'slows' | 'ignores',
  connectivity_state: 'online' as ConnectivityMode,
  warning_mode: 'on' as 'on' | 'baseline',
  sensor_fault: false,
  gate_distance_m: 10,
  response_check_distance_m: 120,
  scenario_name: 'Overspeeding at Village Crossing',
};

export function SimulationPage({
  reducedMotion,
  onDataChanged,
  onResetComplete,
  latestSim,
  onSimResult,
}: {
  reducedMotion: boolean;
  onDataChanged: () => void;
  onResetComplete: () => void;
  latestSim: SimulationRunResponse | null;
  onSimResult: (res: SimulationRunResponse) => void;
}) {
  const [presets, setPresets] = useState<SimulationPreset[]>([]);
  const [segments, setSegments] = useState<SegmentSummary[]>([]);
  const [form, setForm] = useState(DEFAULT_FORM);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [vehiclePct, setVehiclePct] = useState(4);
  const [timeline, setTimeline] = useState<Array<{ id: string; text: string; ts: string }>>([]);

  useEffect(() => {
    let active = true;
    Promise.all([api.presets(), api.segments()])
      .then(([pRes, sRes]) => {
        if (!active) return;
        setPresets(pRes.presets);
        setSegments(sRes.items);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load simulator configuration.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const applyPreset = (preset: SimulationPreset) => {
    setForm((prev) => ({
      ...prev,
      segment_id: preset.segment_id,
      speed_kmh: preset.speed_kmh,
      speed_limit_kmh: preset.speed_limit_kmh,
      geometry_type: preset.geometry_type,
      visibility_pct: preset.visibility_pct,
      pedestrian_present: preset.pedestrian_present,
      animal_present: preset.animal_present,
      near_miss_count: preset.near_miss_count,
      driver_response: preset.driver_response,
      connectivity_state: preset.connectivity_state,
      warning_mode: preset.warning_mode,
      sensor_fault: preset.sensor_fault,
      scenario_name: preset.name,
    }));
    setStatusNote(`Loaded preset: ${preset.name}. Click "Run Scenario" to evaluate and persist.`);
    setVehiclePct(4);
  };

  const animateVehicle = useCallback(() => {
    if (reducedMotion) {
      setVehiclePct(88);
      return;
    }
    setVehiclePct(4);
    const start = performance.now();
    const duration = 1800;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 2);
      setVehiclePct(4 + eased * 86);
      if (progress < 1) {
        requestAnimationFrame(tick);
      }
    };
    requestAnimationFrame(tick);
  }, [reducedMotion]);

  const handleRun = async () => {
    if (running) return;
    setRunning(true);
    setError(null);
    setStatusNote(null);
    animateVehicle();
    try {
      const res = await api.runSimulation(form);
      onSimResult(res);
      onDataChanged();
      const evt = res.event;
      setTimeline((prev) => [
        {
          id: evt.id,
          ts: formatTimeShort(evt.event_time),
          text: evt.sensor_fault
            ? `${evt.segment_name}: Sensor fault — CAUTION fail-safe active (no speed invented).`
            : `${evt.segment_name}: ${evt.speed_kmh?.toFixed(0)} km/h vs ${evt.speed_limit_kmh.toFixed(0)} limit → score ${evt.risk_score?.toFixed(1)} (L${evt.alert_level}${evt.level_2_active && evt.alert_level === 3 ? ' + L2 alarm' : ''})`,
        },
        ...prev.slice(0, 7),
      ]);
      setStatusNote(
        res.outbox_message
          ? `Event ${evt.id} persisted locally. Level 3 notification queued offline (${res.outbox_message.id}).`
          : `Event ${evt.id} persisted to SQLite. Roadside state updated.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Simulation failed.');
    } finally {
      setRunning(false);
    }
  };

  const handleResetScenario = () => {
    setForm(DEFAULT_FORM);
    setVehiclePct(4);
    setError(null);
    setStatusNote('Reset inputs to the worked example (Village Crossing 78 vs 40 km/h).');
  };

  const handleResetDemoData = async () => {
    setResetting(true);
    setError(null);
    try {
      await api.resetDemo();
      setTimeline([]);
      setVehiclePct(4);
      setStatusNote('Demo database reset to repeatable deterministic seed records.');
      onResetComplete();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset demo data.');
    } finally {
      setResetting(false);
    }
  };

  // Live preview of gate timing physics (matching backend formula)
  const previewElapsedSec = form.speed_kmh > 0 ? (form.gate_distance_m * 3.6) / form.speed_kmh : 0;
  const previewCalcSpeed = previewElapsedSec > 0 ? (form.gate_distance_m / previewElapsedSec) * 3.6 : 0;
  const activeEvt = latestSim?.event ?? null;

  if (loading && segments.length === 0) return <LoadingState />;

  return (
    <div>
      <PageHeader
        title="Live Simulation"
        description="Run approaching-vehicle scenarios through the close Gate A/B speed pair, warning sign, and separate 100–150 m downstream response-check sensor."
        actions={
          <>
            <button
              type="button"
              onClick={handleResetScenario}
              className="inline-flex items-center gap-1.5 rounded-md border border-line bg-white px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset scenario
            </button>
            <button
              type="button"
              disabled={resetting}
              onClick={() => void handleResetDemoData()}
              className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-900 hover:bg-red-100 disabled:opacity-50"
            >
              {resetting ? 'Resetting…' : 'Reset demo data'}
            </button>
          </>
        }
      />

      {error && (
        <div className="mb-4">
          <ErrorState message={error} onRetry={() => void handleRun()} />
        </div>
      )}

      {/* Scenario Preset Strip */}
      <div className="mb-5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {presets.map((p) => {
          const selected = form.scenario_name === p.name;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p)}
              className={`rounded-lg border px-3 py-2.5 text-left transition-colors ${
                selected
                  ? 'border-action bg-action-soft text-navy-900'
                  : 'border-line bg-surface text-ink hover:border-line-strong hover:bg-surface-muted'
              }`}
            >
              <div className="text-xs font-semibold">{p.name}</div>
              <div className="mt-0.5 line-clamp-2 text-[11px] text-ink-muted">{p.description}</div>
            </button>
          );
        })}
      </div>

      {/* Animated Road Track + Roadside Hardware Output */}
      <Panel
        title="Approach Track & Live Roadside Unit Output"
        subtitle="Gate A & Gate B form the close calibrated speed-measurement pair. Response-check sits 100–150 m past the sign."
        className="mb-6"
        action={
          <button
            type="button"
            disabled={running}
            onClick={() => void handleRun()}
            className="inline-flex items-center gap-1.5 rounded-md bg-action px-4 py-1.5 text-xs font-semibold text-white hover:bg-action-hover disabled:opacity-60"
          >
            <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            {running ? 'Running…' : 'Run Scenario'}
          </button>
        }
      >
        {/* Schematic Road Animation */}
        <div className="relative mb-5 overflow-hidden rounded-lg border border-slate-700 bg-slate-900 px-4 py-6 text-white">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
            <span className="font-mono">
              Close Speed Pair: {form.gate_distance_m.toFixed(1)} m separation · Δt ={' '}
              {(previewElapsedSec * 1000).toFixed(0)} ms · v = {previewCalcSpeed.toFixed(1)} km/h
            </span>
            <span className="font-mono text-amber-300">
              Downstream response-check: {form.response_check_distance_m} m beyond warning sign
            </span>
          </div>

          <div className="relative h-24 rounded-md bg-slate-800">
            {/* Dashed lane divider */}
            <div className="absolute inset-x-0 top-1/2 border-t-2 border-dashed border-slate-500/70" />

            {/* Gate A */}
            <div className="absolute inset-y-0 left-[18%] flex flex-col items-center justify-between py-1">
              <span className="rounded bg-blue-600 px-1.5 py-0.5 font-mono text-[10px] font-semibold">
                Gate A
              </span>
              <div className="h-full w-0.5 bg-blue-400/80" />
            </div>
            {/* Gate B */}
            <div className="absolute inset-y-0 left-[29%] flex flex-col items-center justify-between py-1">
              <span className="rounded bg-blue-600 px-1.5 py-0.5 font-mono text-[10px] font-semibold">
                Gate B
              </span>
              <div className="h-full w-0.5 bg-blue-400/80" />
            </div>
            {/* Warning Sign */}
            <div className="absolute inset-y-0 left-[49%] flex flex-col items-center justify-between py-1">
              <span className="rounded bg-amber-500 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-950">
                LED Sign
              </span>
              <div className="h-full w-0.5 bg-amber-400/80" />
            </div>
            {/* Separate Response-Check Sensor (100–150 m downstream) */}
            <div className="absolute inset-y-0 left-[82%] flex flex-col items-center justify-between py-1">
              <span className="rounded bg-emerald-600 px-1.5 py-0.5 font-mono text-[10px] font-semibold">
                Check +{form.response_check_distance_m}m
              </span>
              <div className="h-full w-0.5 border-l border-dashed border-emerald-400" />
            </div>

            {/* Animated Vehicle marker */}
            <div
              className="absolute top-1/2 -translate-y-1/2 transition-transform duration-75"
              style={{ left: `${vehiclePct}%` }}
              aria-label={`Simulated vehicle at ${Math.round(vehiclePct)}% of track`}
            >
              <div className="flex h-8 w-14 items-center justify-center rounded border border-white/60 bg-sky-500 font-mono text-[10px] font-bold text-slate-950 shadow-lg">
                {form.sensor_fault ? 'FAULT' : `${form.speed_kmh} km/h`}
              </div>
            </div>
          </div>

          <div className="mt-2 flex flex-wrap justify-between gap-2 text-[10px] text-slate-400">
            <span>Approaching vehicle → Gate A/B speed pair (distance / Δt × 3.6)</span>
            <span>Scale compressed for illustration; downstream check is a distinct sensor zone</span>
          </div>
        </div>

        {/* Roadside LED Board + Actuators */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <div className="led-matrix-bg flex min-h-[112px] flex-col items-center justify-center rounded-lg border-2 border-slate-700 p-4 text-center shadow-inner">
              <div className="text-[10px] tracking-wider text-slate-400">
                P10 LED MESSAGE BOARD (SIMULATED)
              </div>
              <div
                className={`mt-1.5 font-mono text-lg font-bold tracking-wide sm:text-xl ${
                  activeEvt?.sensor_fault
                    ? 'text-amber-300'
                    : activeEvt?.level_2_active
                      ? 'text-orange-400'
                      : activeEvt?.alert_level === 1
                        ? 'text-amber-300'
                        : 'text-emerald-300'
                }`}
              >
                {activeEvt ? activeEvt.board_message : 'READY — RUN SCENARIO'}
              </div>
              {activeEvt && (
                <div className="mt-1.5 text-[11px] text-slate-300">
                  {activeEvt.level_2_active && activeEvt.alert_level === 3
                    ? 'Overall Level 3 Escalation (additive — Level 2 roadside alarm remains active)'
                    : `Board output reflects ${activeEvt.scenario_name}`}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 lg:col-span-6">
            <div className="flex flex-col justify-between rounded-lg border border-line bg-surface-muted p-3">
              <div className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
                <Siren className="h-3.5 w-3.5" aria-hidden="true" />
                Strobe
              </div>
              <div className="mt-2 flex items-center gap-2">
                <span
                  className={`h-4 w-4 rounded-full ${
                    activeEvt?.strobe_active
                      ? reducedMotion
                        ? 'bg-orange-500 ring-2 ring-orange-300'
                        : 'animate-strobe bg-orange-500'
                      : 'bg-slate-300'
                  }`}
                  aria-hidden="true"
                />
                <span className="text-xs font-semibold text-ink">
                  {activeEvt?.strobe_active ? 'Active' : 'Idle'}
                </span>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-lg border border-line bg-surface-muted p-3">
              <div className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
                {activeEvt?.buzzer_active ? (
                  <Volume2 className="h-3.5 w-3.5 text-orange-600" aria-hidden="true" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                Buzzer
              </div>
              <div className="mt-2">
                <div className="text-xs font-semibold text-ink">
                  {activeEvt?.buzzer_active
                    ? 'Sounding (sim)'
                    : activeEvt?.buzzer_suppressed_reason
                      ? 'Suppressed'
                      : 'Silent'}
                </div>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-lg border border-line bg-surface-muted p-3">
              <div className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
                <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                Patrol Alert
              </div>
              <div className="mt-2">
                {latestSim?.outbox_message ? (
                  <StatusPill status="queued_offline" label="Queued offline" />
                ) : latestSim?.alert ? (
                  <StatusPill status="simulated_delivered" label="Sim delivered" />
                ) : (
                  <span className="text-xs font-semibold text-ink-secondary">None</span>
                )}
              </div>
            </div>
          </div>
        </div>

        {activeEvt?.buzzer_suppressed_reason && (
          <div className="mt-3">
            <DisclosureCallout tone="slate">
              <strong>Why buzzer was suppressed:</strong> {activeEvt.buzzer_suppressed_reason}
            </DisclosureCallout>
          </div>
        )}

        {statusNote && (
          <div className="mt-3 rounded-md border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs text-blue-950">
            {statusNote}
          </div>
        )}
      </Panel>

      {/* Controls + Result Score Breakdown */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Panel
          title="Scenario Controls"
          subtitle="Adjust inputs to test edge cases, ignored warnings, offline queueing, or sensor faults"
          className="lg:col-span-7"
        >
          <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="font-medium text-ink-secondary">Demo Segment</span>
              <select
                value={form.segment_id}
                onChange={(e) => {
                  const seg = segments.find((s) => s.id === e.target.value);
                  setForm((f) => ({
                    ...f,
                    segment_id: e.target.value,
                    speed_limit_kmh: seg ? seg.speed_limit_kmh : f.speed_limit_kmh,
                    geometry_type: seg ? seg.geometry_type : f.geometry_type,
                    visibility_pct: seg ? seg.default_visibility_pct : f.visibility_pct,
                    near_miss_count: seg ? seg.near_miss_count : f.near_miss_count,
                    scenario_name: 'Manual configuration',
                  }));
                }}
                className="mt-1 w-full rounded-md border border-line px-2.5 py-2"
              >
                {segments.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} (limit {s.speed_limit_kmh} km/h)
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <div className="flex justify-between">
                <span className="font-medium text-ink-secondary">Vehicle speed (km/h)</span>
                <span className="font-mono font-semibold">{form.speed_kmh} km/h</span>
              </div>
              <input
                type="range"
                min={10}
                max={130}
                value={form.speed_kmh}
                onChange={(e) =>
                  setForm((f) => ({ ...f, speed_kmh: Number(e.target.value), scenario_name: 'Manual configuration' }))
                }
                className="mt-1.5 w-full accent-action"
              />
            </label>

            <label className="block">
              <span className="font-medium text-ink-secondary">Segment speed limit (km/h)</span>
              <input
                type="number"
                min={15}
                max={120}
                value={form.speed_limit_kmh}
                onChange={(e) => setForm((f) => ({ ...f, speed_limit_kmh: Number(e.target.value) }))}
                className="mt-1 w-full rounded-md border border-line px-2.5 py-1.5 font-mono"
              />
            </label>

            <label className="block">
              <span className="font-medium text-ink-secondary">Road geometry</span>
              <select
                value={form.geometry_type}
                onChange={(e) =>
                  setForm((f) => ({ ...f, geometry_type: e.target.value as GeometryType }))
                }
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
              <div className="flex justify-between">
                <span className="font-medium text-ink-secondary">Visibility (%)</span>
                <span className="font-mono font-semibold">{form.visibility_pct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={form.visibility_pct}
                onChange={(e) => setForm((f) => ({ ...f, visibility_pct: Number(e.target.value) }))}
                className="mt-1.5 w-full accent-action"
              />
            </label>

            <label className="block">
              <span className="font-medium text-ink-secondary">Recent near-misses (window)</span>
              <input
                type="number"
                min={0}
                max={10}
                value={form.near_miss_count}
                onChange={(e) => setForm((f) => ({ ...f, near_miss_count: Number(e.target.value) }))}
                className="mt-1 w-full rounded-md border border-line px-2.5 py-1.5 font-mono"
              />
            </label>

            <label className="block">
              <span className="font-medium text-ink-secondary">Downstream response (100–150 m)</span>
              <select
                value={form.driver_response}
                onChange={(e) =>
                  setForm((f) => ({ ...f, driver_response: e.target.value as 'slows' | 'ignores' }))
                }
                className="mt-1 w-full rounded-md border border-line px-2.5 py-1.5"
              >
                <option value="slows">Driver slows to ≤ limit (THANK YOU)</option>
                <option value="ignores">Driver ignores advisory (L2 Alarm)</option>
              </select>
            </label>

            <label className="block">
              <span className="font-medium text-ink-secondary">Gate A–B separation (m)</span>
              <input
                type="number"
                min={2}
                max={30}
                step={0.5}
                value={form.gate_distance_m}
                onChange={(e) => setForm((f) => ({ ...f, gate_distance_m: Number(e.target.value) }))}
                className="mt-1 w-full rounded-md border border-line px-2.5 py-1.5 font-mono"
              />
            </label>

            <label className="block">
              <span className="font-medium text-ink-secondary">Warning mode</span>
              <select
                value={form.warning_mode}
                onChange={(e) =>
                  setForm((f) => ({ ...f, warning_mode: e.target.value as 'on' | 'baseline' }))
                }
                className="mt-1 w-full rounded-md border border-line px-2.5 py-1.5"
              >
                <option value="on">Intervention (Warnings ON)</option>
                <option value="baseline">Baseline (Warnings OFF)</option>
              </select>
            </label>
          </div>

          <div className="mt-4 flex flex-wrap gap-3 border-t border-line pt-4 text-xs">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.pedestrian_present}
                onChange={(e) => setForm((f) => ({ ...f, pedestrian_present: e.target.checked }))}
                className="rounded border-line-strong accent-action"
              />
              Pedestrian in conflict zone
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.animal_present}
                onChange={(e) => setForm((f) => ({ ...f, animal_present: e.target.checked }))}
                className="rounded border-line-strong accent-action"
              />
              Animal / cattle present
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.sensor_fault}
                onChange={(e) => setForm((f) => ({ ...f, sensor_fault: e.target.checked }))}
                className="rounded border-line-strong accent-red-600"
              />
              Simulate faulty sensor (CAUTION fail-safe)
            </label>
            <button
              type="button"
              onClick={() =>
                setForm((f) => ({
                  ...f,
                  connectivity_state: f.connectivity_state === 'online' ? 'offline' : 'online',
                }))
              }
              className={`ml-auto inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-medium ${
                form.connectivity_state === 'online'
                  ? 'border-green-200 bg-green-50 text-green-900'
                  : 'border-amber-300 bg-amber-50 text-amber-950'
              }`}
            >
              {form.connectivity_state === 'online' ? (
                <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Simulated node: {form.connectivity_state}
            </button>
          </div>
        </Panel>

        <Panel
          title="Risk Score & State Result"
          subtitle="Illustrative prototype score (0–100), not crash probability"
          className="lg:col-span-5"
        >
          {!activeEvt ? (
            <div className="flex min-h-[220px] flex-col items-center justify-center rounded-md border border-dashed border-line-strong bg-surface-muted p-6 text-center text-xs text-ink-muted">
              <AlertTriangle className="mb-2 h-5 w-5 text-slate-400" aria-hidden="true" />
              Click <strong className="mx-1 text-ink">Run Scenario</strong> to persist a synthetic
              event and view the weighted factor breakdown.
            </div>
          ) : (
            <div className="space-y-4 text-xs">
              <div className="flex items-center justify-between rounded-lg border border-line bg-surface-muted p-3.5">
                <div>
                  <div className="text-ink-muted">Computed Risk Score</div>
                  <div className="mt-1 flex items-center gap-2">
                    <LevelBadge level={activeEvt.alert_level} sensorFault={activeEvt.sensor_fault} />
                    <span className="font-semibold text-ink">{activeEvt.risk_label}</span>
                  </div>
                </div>
                <div
                  className="font-mono text-3xl font-bold tabular-nums"
                  style={{ color: riskColorHex(activeEvt.risk_score) }}
                >
                  {activeEvt.risk_score !== null ? activeEvt.risk_score.toFixed(1) : '—'}
                </div>
              </div>

              {activeEvt.factors.components && (
                <div className="space-y-2">
                  {[
                    { key: 'speed', label: 'S — Speed risk (30%)' },
                    { key: 'geometry', label: 'G — Geometry risk (25%)' },
                    { key: 'visibility', label: 'V — Visibility risk (15%)' },
                    { key: 'vru', label: 'P — Vulnerable user (15%)' },
                    { key: 'history', label: 'H — Near-miss history (15%)' },
                  ].map((row) => {
                    const raw = activeEvt.factors.components?.[row.key] ?? 0;
                    const wt = activeEvt.factors.weighted?.[row.key] ?? 0;
                    return (
                      <div key={row.key}>
                        <div className="mb-0.5 flex justify-between font-mono">
                          <span className="font-sans text-ink-secondary">{row.label}</span>
                          <span>
                            {raw.toFixed(1)} → <strong>+{wt.toFixed(1)}</strong>
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-action"
                            style={{ width: `${Math.min(100, raw)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="rounded-md border border-line bg-white p-3">
                <div className="mb-1.5 font-semibold text-ink">Transition Timeline</div>
                <ol className="space-y-1.5">
                  {activeEvt.level_transitions.map((t, i) => (
                    <li key={`${t.stage}-${i}`} className="text-ink-secondary">
                      <span className="mr-1.5 font-mono font-semibold text-ink">L{t.level}</span>
                      {t.reason}
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          )}

          {timeline.length > 0 && (
            <div className="mt-4 border-t border-line pt-3">
              <div className="mb-1.5 text-[11px] font-semibold text-ink-muted">
                Session Run Log
              </div>
              <ul className="space-y-1 text-[11px] text-ink-secondary">
                {timeline.map((item) => (
                  <li key={item.id} className="font-mono">
                    <span className="text-ink-muted">{item.ts}</span> {item.text}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
