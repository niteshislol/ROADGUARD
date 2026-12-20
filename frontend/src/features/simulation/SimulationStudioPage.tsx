import { Component, Suspense, lazy, useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  Bell,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  Layers,
  Moon,
  Play,
  RotateCcw,
  Siren,
  SlidersHorizontal,
  Sun,
  Tag,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { api } from '@/lib/api';
import { stopAlertFeedback, triggerAlertFeedback } from '@/lib/feedback';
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
import type { CameraPresetKey, HardwarePartKey } from '@/features/hardware-lab/RoadsideUnitScene';

const LazyScene = lazy(() =>
  import('@/features/hardware-lab/RoadsideUnitScene').then((m) => ({ default: m.RoadsideUnitScene })),
);

class WebGLErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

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

const COMPONENT_INFO: Record<HardwarePartKey, { name: string; role: string; pocNote: string }> = {
  led_board: {
    name: 'P10 LED Warning Board',
    role: 'Displays live measured approach speed, limit, SLOW DOWN, DANGER AHEAD, THANK YOU, or static CAUTION.',
    pocNote: 'Anti-glare visor shown conceptually. Brightness dimming requires authority review.',
  },
  gates: {
    name: 'Close Speed Pair (Gate A & Gate B)',
    role: 'Measures transit time Δt across a known short gap to compute approach speed: (distance_m ÷ Δt) × 3.6.',
    pocNote: 'Beams flash orange as the vehicle crosses each gate. Tabletop build uses IR break-beams.',
  },
  response_check: {
    name: 'Downstream Response-Check (+100–150 m*)',
    role: 'Distinct sensor zone past the warning sign that checks if the driver slowed to ≤ limit or ignored the advisory.',
    pocNote: '*Compressed conceptual scale. Physical build uses a separate calibrated speed pair or validated radar.',
  },
  enclosure: {
    name: 'IP66 Enclosure / ESP32 Controller',
    role: 'Runs local Level 0–2 logic, powers the node from LiFePO4 battery, and queues Level 3 alerts when offline.',
    pocNote: 'Toggle Exploded view to inspect the ESP32 PCB and 12.8V LiFePO4 battery pack.',
  },
  solar: {
    name: 'Monocrystalline Solar Panel',
    role: 'Recharges the internal battery pack for autonomous off-grid rural highway operation.',
    pocNote: 'Panel sizing and autonomy days require local insolation study before field deployment.',
  },
  strobe: {
    name: 'Strobe Beacon & Piezo Buzzer',
    role: 'Level 2 high-conspicuity rotating beacon plus rate-limited horn buzzer with cooldown and quiet-hours suppression.',
    pocNote: 'Simulated visually with expanding acoustic wave rings; respects community noise limits.',
  },
  sensors: {
    name: 'LDR Light & PIR/Thermal Pod',
    role: 'Detects low ambient visibility (LDR) and vulnerable road users in the crossing zone (PIR/thermal concept).',
    pocNote: 'Zero cameras, zero number-plate recognition (ANPR), zero personal data.',
  },
  pole: {
    name: 'Mounting Pole & Anchor Base',
    role: 'Elevates the display and solar panel above vegetation and splashback with side cable conduit.',
    pocNote: 'Foundation depth, wind load, and road setback require structural engineering approval.',
  },
  crossing: {
    name: 'Conflict / Crossing Zone',
    role: 'Represents village market, school, or cattle conflict areas feeding the P (vulnerable user) risk factor.',
    pocNote: 'Illustrative scene prop only.',
  },
};

function TrackSchematic2D({
  gateDistanceM,
  elapsedSec,
  calcSpeed,
  responseCheckDistM,
  speedKmh,
  sensorFault,
  vehiclePct,
}: {
  gateDistanceM: number;
  elapsedSec: number;
  calcSpeed: number;
  responseCheckDistM: number;
  speedKmh: number;
  sensorFault: boolean;
  vehiclePct: number;
}) {
  return (
    <div className="flex h-full flex-col justify-center bg-slate-900 px-6 py-8 text-white">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
        <span className="font-mono">
          Gate A–B Pair: {gateDistanceM.toFixed(1)} m · Δt = {(elapsedSec * 1000).toFixed(0)} ms · v ={' '}
          {calcSpeed.toFixed(1)} km/h
        </span>
        <span className="font-mono text-emerald-300">
          Response-check: +{responseCheckDistM} m beyond warning sign
        </span>
      </div>
      <div className="relative h-32 rounded-lg border border-slate-700 bg-slate-800">
        <div className="absolute inset-x-0 top-1/2 border-t-2 border-dashed border-slate-500/70" />
        <div className="absolute inset-y-0 left-[18%] flex flex-col items-center justify-between py-1.5">
          <span className="rounded bg-blue-600 px-2 py-0.5 font-mono text-[10px] font-semibold">Gate A</span>
          <div className="h-full w-0.5 bg-blue-400" />
        </div>
        <div className="absolute inset-y-0 left-[30%] flex flex-col items-center justify-between py-1.5">
          <span className="rounded bg-blue-600 px-2 py-0.5 font-mono text-[10px] font-semibold">Gate B</span>
          <div className="h-full w-0.5 bg-blue-400" />
        </div>
        <div className="absolute inset-y-0 left-[50%] flex flex-col items-center justify-between py-1.5">
          <span className="rounded bg-amber-500 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-950">
            LED Sign
          </span>
          <div className="h-full w-0.5 bg-amber-400" />
        </div>
        <div className="absolute inset-y-0 left-[82%] flex flex-col items-center justify-between py-1.5">
          <span className="rounded bg-emerald-600 px-2 py-0.5 font-mono text-[10px] font-semibold">
            Check +{responseCheckDistM}m
          </span>
          <div className="h-full w-0.5 border-l border-dashed border-emerald-400" />
        </div>
        <div
          className="absolute top-1/2 -translate-y-1/2 transition-transform duration-75"
          style={{ left: `${vehiclePct}%` }}
        >
          <div className="flex h-9 w-16 items-center justify-center rounded border border-white/60 bg-sky-500 font-mono text-[10px] font-bold text-slate-950 shadow-lg">
            {sensorFault ? 'FAULT' : `${speedKmh} km/h`}
          </div>
        </div>
      </div>
      <p className="mt-3 text-center text-[11px] text-slate-400">
        2D schematic view (offline-safe / WebGL fallback). Scale compressed for clarity.
      </p>
    </div>
  );
}

export interface TutorialSimDirective {
  stepKey: string;
  presetId?: string;
  run?: boolean;
  camera?: CameraPresetKey;
  exploded?: boolean;
  night?: boolean;
  highlightPart?: HardwarePartKey;
}

export function SimulationStudioPage({
  reducedMotion,
  onDataChanged,
  latestSim,
  onSimResult,
  tutorialDirective,
  onOpenAdmin,
}: {
  reducedMotion: boolean;
  onDataChanged: () => void;
  onResetComplete: () => void;
  latestSim: SimulationRunResponse | null;
  onSimResult: (res: SimulationRunResponse) => void;
  tutorialDirective?: TutorialSimDirective | null;
  onOpenAdmin?: () => void;
}) {
  const [presets, setPresets] = useState<SimulationPreset[]>([]);
  const [segments, setSegments] = useState<SegmentSummary[]>([]);
  const [form, setForm] = useState(DEFAULT_FORM);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [timeline, setTimeline] = useState<Array<{ id: string; text: string; ts: string }>>([]);

  // 3D Stage controls
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [exploded, setExploded] = useState(false);
  const [nightMode, setNightMode] = useState(false);
  const [showLabels, setShowLabels] = useState(true);
  const [showBeams, setShowBeams] = useState(true);
  const [cameraPreset, setCameraPreset] = useState<CameraPresetKey>('hero');
  const [resetSignal, setResetSignal] = useState(0);
  const [vehicleTrigger, setVehicleTrigger] = useState(0);
  const [vehiclePct, setVehiclePct] = useState(4);
  const [selectedPart, setSelectedPart] = useState<HardwarePartKey>('led_board');
  const [showControls, setShowControls] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [lastTutorialKey, setLastTutorialKey] = useState<string | null>(null);

  useEffect(() => () => stopAlertFeedback(), []);

  // Automated 2-minute tutorial choreography inside Live 3D Simulation
  // ALWAYS scrolls cleanly to #sim-stage FIRST, then starts the vehicle run after settle!
  useEffect(() => {
    if (!tutorialDirective || tutorialDirective.stepKey === lastTutorialKey) return;
    setLastTutorialKey(tutorialDirective.stepKey);

    let runTimer: number | undefined;
    const matchedPreset = tutorialDirective.presetId
      ? presets.find((p) => p.id === tutorialDirective.presetId)
      : undefined;

    if (matchedPreset) {
      setForm((prev) => ({
        ...prev,
        segment_id: matchedPreset.segment_id,
        speed_kmh: matchedPreset.speed_kmh,
        speed_limit_kmh: matchedPreset.speed_limit_kmh,
        geometry_type: matchedPreset.geometry_type,
        visibility_pct: matchedPreset.visibility_pct,
        pedestrian_present: matchedPreset.pedestrian_present,
        animal_present: matchedPreset.animal_present,
        near_miss_count: matchedPreset.near_miss_count,
        driver_response: matchedPreset.driver_response,
        connectivity_state: matchedPreset.connectivity_state,
        warning_mode: matchedPreset.warning_mode,
        sensor_fault: matchedPreset.sensor_fault,
        scenario_name: matchedPreset.name,
      }));
    }
    if (tutorialDirective.camera) {
      setViewMode('3d');
      setCameraPreset(tutorialDirective.camera);
      setResetSignal((v) => v + 1);
    }
    if (typeof tutorialDirective.exploded === 'boolean') {
      setExploded(tutorialDirective.exploded);
    }
    if (typeof tutorialDirective.night === 'boolean') {
      setNightMode(tutorialDirective.night);
    }
    if (tutorialDirective.highlightPart) {
      setSelectedPart(tutorialDirective.highlightPart);
    }
    if (tutorialDirective.run) {
      const payload = matchedPreset
        ? {
            segment_id: matchedPreset.segment_id,
            speed_kmh: matchedPreset.speed_kmh,
            speed_limit_kmh: matchedPreset.speed_limit_kmh,
            geometry_type: matchedPreset.geometry_type,
            visibility_pct: matchedPreset.visibility_pct,
            pedestrian_present: matchedPreset.pedestrian_present,
            animal_present: matchedPreset.animal_present,
            near_miss_count: matchedPreset.near_miss_count,
            driver_response: matchedPreset.driver_response,
            connectivity_state: matchedPreset.connectivity_state,
            warning_mode: matchedPreset.warning_mode,
            sensor_fault: matchedPreset.sensor_fault,
            gate_distance_m: 10,
            response_check_distance_m: 120,
            scenario_name: matchedPreset.name,
          }
        : DEFAULT_FORM;

      // Wait so the browser finishes scrolling to #sim-stage BEFORE the SUV rolls out!
      runTimer = window.setTimeout(() => {
        setVehicleTrigger((v) => v + 1);
        void api
          .runSimulation(payload)
          .then((res) => {
            onSimResult(res);
            onDataChanged();
            triggerAlertFeedback({
              alertLevel: res.event.alert_level,
              buzzerActive: res.event.buzzer_active,
              sensorFault: res.event.sensor_fault,
              enabled: soundEnabled,
              reducedMotion,
            });
          })
          .catch(() => {});
      }, 900);
    }

    return () => {
      if (runTimer !== undefined) window.clearTimeout(runTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tutorialDirective]);

  const webglSupported = (() => {
    try {
      const c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
    } catch {
      return false;
    }
  })();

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
        setError(err instanceof Error ? err.message : 'Failed to load simulator presets.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const animate2DVehicle = useCallback(() => {
    if (reducedMotion) {
      setVehiclePct(86);
      return;
    }
    setVehiclePct(4);
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / 1800);
      setVehiclePct(4 + (1 - Math.pow(1 - p, 2)) * 84);
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, [reducedMotion]);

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
    // Auto-match Day/Night lighting to visibility so judges instantly see the scenario context
    setNightMode(preset.visibility_pct <= 30);
    setStatusNote(`Preset loaded: ${preset.name}. Click "Run Scenario" to drive the vehicle and compute risk.`);
    setVehiclePct(4);
  };

  const handleRun = async () => {
    if (running) return;
    setRunning(true);
    setError(null);
    setStatusNote(null);
    setVehicleTrigger((v) => v + 1);
    if (viewMode === '2d') {
      animate2DVehicle();
    }
    try {
      const res = await api.runSimulation(form);
      onSimResult(res);
      onDataChanged();
      const evt = res.event;
      triggerAlertFeedback({
        alertLevel: evt.alert_level,
        buzzerActive: evt.buzzer_active,
        sensorFault: evt.sensor_fault,
        enabled: soundEnabled,
        reducedMotion,
      });
      setTimeline((prev) => [
        {
          id: evt.id,
          ts: formatTimeShort(evt.event_time),
          text: evt.sensor_fault
            ? `${evt.segment_name}: Sensor fault — fail-safe CAUTION active (no speed invented).`
            : `${evt.segment_name}: ${evt.speed_kmh?.toFixed(0)} vs ${evt.speed_limit_kmh.toFixed(0)} km/h → score ${evt.risk_score?.toFixed(1)} (L${evt.alert_level}${evt.level_2_active && evt.alert_level === 3 ? ' + L2 alarm' : ''})`,
        },
        ...prev.slice(0, 6),
      ]);
      setStatusNote(
        res.outbox_message
          ? `Event ${evt.id} persisted locally. Level 3 escalation queued offline (${res.outbox_message.id}).`
          : `Event ${evt.id} persisted to SQLite. 3D LED board, strobe & buzzer synced.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Simulation failed.');
    } finally {
      setRunning(false);
    }
  };

  const handleResetScenario = () => {
    stopAlertFeedback();
    setForm(DEFAULT_FORM);
    setNightMode(false);
    setExploded(false);
    setCameraPreset('hero');
    setResetSignal((v) => v + 1);
    setVehiclePct(4);
    setError(null);
    setStatusNote('Reset to worked example: Village Crossing 78 vs 40 km/h (expected score 82.0).');
  };

  const previewElapsedSec = form.speed_kmh > 0 ? (form.gate_distance_m * 3.6) / form.speed_kmh : 0;
  const previewCalcSpeed = previewElapsedSec > 0 ? (form.gate_distance_m / previewElapsedSec) * 3.6 : 0;
  const activeEvt = latestSim?.event ?? null;
  const boardMessage = activeEvt?.board_message ?? `${form.speed_kmh} KM/H | LIMIT ${form.speed_limit_kmh} | READY`;
  const alertLevel = activeEvt?.alert_level ?? 0;
  const strobeActive = activeEvt?.strobe_active ?? false;
  const buzzerActive = activeEvt?.buzzer_active ?? false;
  const sensorFault = activeEvt?.sensor_fault ?? false;
  const partInfo = COMPONENT_INFO[selectedPart];

  if (loading && segments.length === 0) return <LoadingState />;

  return (
    <div>
      <PageHeader
        title="Live 3D Simulation"
        description="Unified judge-demo stage: pick a scenario, run the approaching vehicle through Gate A/B, and watch the 3D roadside unit, risk formula, and patrol escalation react together."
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
              disabled={running}
              onClick={() => void handleRun()}
              className="inline-flex items-center gap-1.5 rounded-md bg-action px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-action-hover disabled:opacity-60"
            >
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              {running ? 'Running…' : 'Run Scenario'}
            </button>
          </>
        }
      />

      {error && (
        <div className="mb-4">
          <ErrorState message={error} onRetry={() => void handleRun()} />
        </div>
      )}

      {/* Step 1: One-Click Scenario Presets */}
      <div className="mb-4 grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
        {presets.map((p) => {
          const selected = form.scenario_name === p.name;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p)}
              className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                selected
                  ? 'border-action bg-action-soft text-navy-900 ring-1 ring-action/20'
                  : 'border-line bg-surface text-ink hover:border-line-strong hover:bg-surface-muted'
              }`}
            >
              <div className="text-xs font-semibold leading-snug">{p.name}</div>
              <div className="mt-0.5 line-clamp-1 text-[11px] text-ink-muted">{p.speed_kmh} vs {p.speed_limit_kmh} km/h</div>
            </button>
          );
        })}
      </div>

      {/* Step 2: Unified 3D Interactive Stage + Live Side Readout */}
      <div id="sim-stage" className="mb-5 grid scroll-mt-24 grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-sm">
            {/* Compact Stage Toolbar */}
            <div className="flex flex-wrap items-center gap-1.5 border-b border-line px-3.5 py-2 text-xs">
              <div className="mr-1 flex rounded border border-line bg-surface-muted p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('3d')}
                  className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                    viewMode === '3d' ? 'bg-navy-900 text-white' : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  3D View
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('2d')}
                  className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                    viewMode === '2d' ? 'bg-navy-900 text-white' : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  2D Track
                </button>
              </div>

              {viewMode === '3d' && (
                <>
                  <button
                    type="button"
                    onClick={() => setExploded((v) => !v)}
                    aria-pressed={exploded}
                    className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium ${
                      exploded ? 'border-action bg-action-soft text-action' : 'border-line text-ink-secondary hover:bg-surface-muted'
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                    Exploded
                  </button>
                  <button
                    type="button"
                    onClick={() => setNightMode((v) => !v)}
                    aria-pressed={nightMode}
                    className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium ${
                      nightMode ? 'border-navy-900 bg-navy-900 text-white' : 'border-line text-ink-secondary hover:bg-surface-muted'
                    }`}
                  >
                    {nightMode ? <Moon className="h-3.5 w-3.5" aria-hidden="true" /> : <Sun className="h-3.5 w-3.5" aria-hidden="true" />}
                    {nightMode ? 'Night' : 'Day'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowBeams((v) => !v)}
                    aria-pressed={showBeams}
                    className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium ${
                      showBeams ? 'border-action bg-action-soft text-action' : 'border-line text-ink-secondary hover:bg-surface-muted'
                    }`}
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    Beams
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowLabels((v) => !v)}
                    aria-pressed={showLabels}
                    className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium ${
                      showLabels ? 'border-action bg-action-soft text-action' : 'border-line text-ink-secondary hover:bg-surface-muted'
                    }`}
                  >
                    <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                    Labels
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => {
                  setSoundEnabled((prev) => {
                    if (prev) stopAlertFeedback();
                    return !prev;
                  });
                }}
                aria-pressed={soundEnabled}
                title="Gentle attention chime (<2.5s) and subtle vibration on supported devices"
                className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium ${
                  soundEnabled
                    ? 'border-blue-300 bg-blue-50 text-blue-900'
                    : 'border-line text-ink-secondary hover:bg-surface-muted'
                }`}
              >
                {soundEnabled ? (
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {soundEnabled ? 'Alert tone' : 'Muted'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setCameraPreset('hero');
                  setResetSignal((v) => v + 1);
                  setVehicleTrigger((v) => v + 1);
                  if (viewMode === '2d') {
                    animate2DVehicle();
                  }
                }}
                className="ml-auto inline-flex items-center gap-1 rounded border border-line px-2 py-1 text-[11px] font-medium text-ink-secondary hover:bg-surface-muted"
              >
                Replay vehicle
              </button>
            </div>

            {/* Camera presets bar when in 3D */}
            {viewMode === '3d' && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-muted/70 px-3.5 py-1.5 text-[11px]">
                <div className="flex flex-wrap items-center gap-1">
                  <Camera className="mr-1 h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                  {([
                    ['hero', 'Hero 3/4'],
                    ['unit', 'Close-Up Unit'],
                    ['gates', 'Gates View'],
                    ['overhead', 'Overhead'],
                  ] as const).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setCameraPreset(key);
                        setResetSignal((v) => v + 1);
                      }}
                      className={`rounded px-2 py-0.5 font-medium ${
                        cameraPreset === key ? 'bg-navy-900 text-white' : 'text-ink-secondary hover:bg-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <span className="font-mono text-[10px] text-ink-muted">
                  Gate A–B: {form.gate_distance_m.toFixed(1)}m · Δt={(previewElapsedSec * 1000).toFixed(0)}ms · Check +{form.response_check_distance_m}m
                </span>
              </div>
            )}

            {/* Main Hero Viewport */}
            <div
              className={`relative isolate h-[440px] w-full overflow-hidden transition-colors duration-300 sm:h-[500px] ${
                nightMode ? 'bg-[#061120]' : 'bg-[#bfd9f2]'
              }`}
            >
              {viewMode === '2d' || !webglSupported ? (
                <TrackSchematic2D
                  gateDistanceM={form.gate_distance_m}
                  elapsedSec={previewElapsedSec}
                  calcSpeed={previewCalcSpeed}
                  responseCheckDistM={form.response_check_distance_m}
                  speedKmh={form.speed_kmh}
                  sensorFault={form.sensor_fault}
                  vehiclePct={vehiclePct}
                />
              ) : (
                <WebGLErrorBoundary
                  fallback={
                    <TrackSchematic2D
                      gateDistanceM={form.gate_distance_m}
                      elapsedSec={previewElapsedSec}
                      calcSpeed={previewCalcSpeed}
                      responseCheckDistM={form.response_check_distance_m}
                      speedKmh={form.speed_kmh}
                      sensorFault={form.sensor_fault}
                      vehiclePct={vehiclePct}
                    />
                  }
                >
                  <Suspense
                    fallback={
                      <div className="flex h-full items-center justify-center bg-slate-900 text-xs text-slate-300">
                        Loading 3D simulation scene…
                      </div>
                    }
                  >
                    <LazyScene
                      boardMessage={boardMessage}
                      alertLevel={alertLevel}
                      strobeActive={strobeActive}
                      buzzerActive={buzzerActive}
                      sensorFault={sensorFault}
                      driverResponse={form.driver_response}
                      exploded={exploded}
                      nightMode={nightMode}
                      showLabels={showLabels}
                      showBeams={showBeams}
                      vehicleTrigger={vehicleTrigger}
                      reducedMotion={reducedMotion}
                      selectedPart={selectedPart}
                      onSelectPart={setSelectedPart}
                      cameraPreset={cameraPreset}
                      resetCameraSignal={resetSignal}
                    />
                  </Suspense>
                </WebGLErrorBoundary>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface-muted px-4 py-2 text-[11px] text-ink-muted">
              <span>Conceptual 3D model (not certified CAD) · Click any component to inspect its role.</span>
              <span>Drag to orbit · Scroll to zoom</span>
            </div>
          </div>
        </div>

        {/* Live Result & 3-Step Story Card (Crystal Clear for Judges!) */}
        <div className="flex flex-col gap-4 xl:col-span-4">
          <div className="rounded-xl border border-line bg-surface p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-medium text-ink-muted">Prototype Risk Score</div>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <LevelBadge level={alertLevel} sensorFault={sensorFault} />
                  {activeEvt?.level_2_active && activeEvt.alert_level === 3 && (
                    <span className="rounded border border-orange-200 bg-orange-50 px-1.5 py-0.5 text-[10px] font-semibold text-orange-900">
                      + L2 alarm active
                    </span>
                  )}
                </div>
              </div>
              <div className="text-right">
                <div
                  className="font-mono text-3xl font-bold leading-none tabular-nums"
                  style={{ color: riskColorHex(activeEvt?.risk_score ?? null) }}
                >
                  {activeEvt?.risk_score !== null && activeEvt?.risk_score !== undefined
                    ? activeEvt.risk_score.toFixed(1)
                    : '—'}
                </div>
                <div className="mt-0.5 text-[10px] text-ink-muted">/ 100 (not crash %)</div>
              </div>
            </div>

            {/* Live LED Board Replica */}
            <div className="led-matrix-bg mt-3 rounded-md border border-slate-700 px-3 py-2.5 text-center font-mono text-xs font-bold tracking-wide text-orange-300">
              {boardMessage}
            </div>

            {/* 3-Step Closed-Loop Readout */}
            <ol className="mt-3 space-y-2 text-xs">
              <li className="flex items-start gap-2 rounded-md border border-line bg-surface-muted px-2.5 py-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" aria-hidden="true" />
                <div>
                  <div className="font-semibold text-ink">1. Approach Speed (Gate A/B)</div>
                  <div className="font-mono text-[11px] text-ink-secondary">
                    {activeEvt
                      ? activeEvt.sensor_fault
                        ? 'FAULT — no speed invented'
                        : `${activeEvt.speed_kmh?.toFixed(1)} km/h vs ${activeEvt.speed_limit_kmh.toFixed(0)} limit (${activeEvt.elapsed_ms?.toFixed(0)} ms)`
                      : `${previewCalcSpeed.toFixed(1)} km/h (ready)`}
                  </div>
                </div>
              </li>
              <li className="flex items-start gap-2 rounded-md border border-line bg-surface-muted px-2.5 py-2">
                <Siren className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${strobeActive ? 'text-orange-600' : 'text-slate-400'}`} aria-hidden="true" />
                <div>
                  <div className="font-semibold text-ink">2. Local Warning Outputs</div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-ink-secondary">
                    <span>Strobe: <strong>{strobeActive ? 'ON' : 'Off'}</strong></span>
                    <span className="inline-flex items-center gap-1">
                      {buzzerActive ? <Volume2 className="h-3 w-3 text-orange-600" /> : <VolumeX className="h-3 w-3" />}
                      Buzzer: <strong>{buzzerActive ? 'ON' : activeEvt?.buzzer_suppressed_reason ? 'Suppressed' : 'Off'}</strong>
                    </span>
                  </div>
                </div>
              </li>
              <li className="flex items-start gap-2 rounded-md border border-line bg-surface-muted px-2.5 py-2">
                <Bell className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${latestSim?.alert ? 'text-red-600' : 'text-slate-400'}`} aria-hidden="true" />
                <div className="flex w-full items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-ink">3. Patrol Escalation (Sim)</div>
                    <div className="text-[11px] text-ink-secondary">
                      {latestSim?.outbox_message
                        ? 'Queued offline in outbox'
                        : latestSim?.alert
                          ? 'Simulated delivery logged'
                          : 'No escalation needed'}
                    </div>
                  </div>
                  {latestSim?.outbox_message ? (
                    <StatusPill status="queued_offline" label="Queued" />
                  ) : latestSim?.alert ? (
                    onOpenAdmin ? (
                      <button
                        type="button"
                        onClick={onOpenAdmin}
                        className="rounded border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-800 hover:bg-red-100"
                      >
                        View in Admin →
                      </button>
                    ) : (
                      <StatusPill status="simulated_delivered" label="Sent (sim)" />
                    )
                  ) : null}
                </div>
              </li>
            </ol>

            {/* Weighted Factor Bars */}
            {activeEvt?.factors.components && (
              <div className="mt-3 space-y-1.5 border-t border-line pt-3 text-[11px]">
                {[
                  { key: 'speed', label: 'S · Speed (30%)' },
                  { key: 'geometry', label: 'G · Geometry (25%)' },
                  { key: 'visibility', label: 'V · Visibility (15%)' },
                  { key: 'vru', label: 'P · Vulnerable user (15%)' },
                  { key: 'history', label: 'H · Near-misses (15%)' },
                ].map((row) => {
                  const raw = activeEvt.factors.components?.[row.key] ?? 0;
                  const wt = activeEvt.factors.weighted?.[row.key] ?? 0;
                  return (
                    <div key={row.key}>
                      <div className="flex justify-between font-mono">
                        <span className="font-sans text-ink-secondary">{row.label}</span>
                        <span>
                          {raw.toFixed(0)} → <strong>+{wt.toFixed(1)}</strong>
                        </span>
                      </div>
                      <div className="mt-0.5 h-1.5 rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-action" style={{ width: `${Math.min(100, raw)}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {activeEvt?.buzzer_suppressed_reason && (
              <div className="mt-3">
                <DisclosureCallout tone="slate">
                  <strong>Buzzer suppressed:</strong> {activeEvt.buzzer_suppressed_reason}
                </DisclosureCallout>
              </div>
            )}
            {statusNote && (
              <div className="mt-3 rounded border border-blue-200 bg-blue-50 px-2.5 py-2 text-[11px] text-blue-950">
                {statusNote}
              </div>
            )}
          </div>

          {/* Interactive 3D Part Inspector */}
          <div className="rounded-xl border border-line bg-surface p-4 text-xs">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-semibold text-ink">3D Component Inspector</h2>
              <span className="text-[10px] text-ink-muted">Click part in 3D or below</span>
            </div>
            <div className="mb-2.5 flex flex-wrap gap-1">
              {(Object.keys(COMPONENT_INFO) as HardwarePartKey[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedPart(key)}
                  className={`rounded border px-2 py-0.5 text-[10px] font-medium ${
                    selectedPart === key
                      ? 'border-action bg-action text-white'
                      : 'border-line bg-surface text-ink-secondary hover:bg-surface-muted'
                  }`}
                >
                  {COMPONENT_INFO[key].name.split(' ')[0]}
                </button>
              ))}
            </div>
            <div className="rounded-md border border-line bg-surface-muted p-3">
              <div className="font-semibold text-ink">{partInfo.name}</div>
              <p className="mt-1 leading-relaxed text-ink-secondary">{partInfo.role}</p>
              <p className="mt-1.5 border-t border-line pt-1.5 text-[10px] text-amber-900">
                {partInfo.pocNote}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Step 3: Collapsible Fine-Tune Controls + Transition Timeline */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="rounded-lg border border-line bg-surface">
            <button
              type="button"
              onClick={() => setShowControls((v) => !v)}
              className="flex w-full items-center justify-between px-5 py-3.5 text-left"
              aria-expanded={showControls}
            >
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-action" aria-hidden="true" />
                <div>
                  <div className="text-sm font-semibold text-ink">Fine-Tune Scenario Parameters</div>
                  <div className="text-xs text-ink-muted">
                    Adjust speed, limit, visibility, pedestrian/animal, response-check, offline link &amp; sensor fault
                  </div>
                </div>
              </div>
              {showControls ? <ChevronUp className="h-4 w-4 text-ink-muted" /> : <ChevronDown className="h-4 w-4 text-ink-muted" />}
            </button>

            {showControls && (
              <div className="border-t border-line p-5">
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
                      <span className="font-medium text-ink-secondary">Vehicle speed</span>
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
                    <span className="font-medium text-ink-secondary">Segment limit (km/h)</span>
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
                      onChange={(e) => setForm((f) => ({ ...f, geometry_type: e.target.value as GeometryType }))}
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
                      <span className="font-medium text-ink-secondary">Visibility</span>
                      <span className="font-mono font-semibold">{form.visibility_pct}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={form.visibility_pct}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setForm((f) => ({ ...f, visibility_pct: v }));
                        setNightMode(v <= 30);
                      }}
                      className="mt-1.5 w-full accent-action"
                    />
                  </label>

                  <label className="block">
                    <span className="font-medium text-ink-secondary">Recent near-misses</span>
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
                    <span className="font-medium text-ink-secondary">Driver response (+{form.response_check_distance_m} m)</span>
                    <select
                      value={form.driver_response}
                      onChange={(e) => setForm((f) => ({ ...f, driver_response: e.target.value as 'slows' | 'ignores' }))}
                      className="mt-1 w-full rounded-md border border-line px-2.5 py-1.5"
                    >
                      <option value="slows">Slows to ≤ limit (THANK YOU)</option>
                      <option value="ignores">Ignores advisory (L2 Alarm)</option>
                    </select>
                  </label>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4 text-xs">
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={form.pedestrian_present}
                      onChange={(e) => setForm((f) => ({ ...f, pedestrian_present: e.target.checked }))}
                      className="accent-action"
                    />
                    Pedestrian present
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={form.animal_present}
                      onChange={(e) => setForm((f) => ({ ...f, animal_present: e.target.checked }))}
                      className="accent-action"
                    />
                    Animal / cattle
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={form.sensor_fault}
                      onChange={(e) => setForm((f) => ({ ...f, sensor_fault: e.target.checked }))}
                      className="accent-red-600"
                    />
                    Sensor fault (CAUTION)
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
                    Node link: {form.connectivity_state}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <Panel
          title="Decision Timeline & Run Log"
          subtitle="Clear step-by-step trace for demo narration"
          className="lg:col-span-5"
        >
          {!activeEvt ? (
            <p className="text-xs text-ink-muted">
              Click <strong>Run Scenario</strong> to generate an auditable state-machine trace.
            </p>
          ) : (
            <ol className="space-y-2 text-xs">
              {activeEvt.level_transitions.map((t, i) => (
                <li key={`${t.stage}-${i}`} className="rounded border border-line bg-surface-muted px-3 py-2">
                  <span className="mr-1.5 font-mono font-semibold text-ink">L{t.level}</span>
                  <span className="text-ink-secondary">{t.reason}</span>
                </li>
              ))}
            </ol>
          )}
          {timeline.length > 0 && (
            <div className="mt-4 border-t border-line pt-3">
              <div className="mb-1.5 text-[11px] font-semibold text-ink-muted">Recent Runs</div>
              <ul className="space-y-1 font-mono text-[11px] text-ink-secondary">
                {timeline.map((item) => (
                  <li key={item.id}>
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
