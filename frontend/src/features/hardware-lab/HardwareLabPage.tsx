import { Component, Suspense, lazy, useState, type ReactNode } from 'react';
import { Camera, Eye, Layers, Moon, Play, RotateCcw, Sun, Tag } from 'lucide-react';
import { api } from '@/lib/api';
import type { SimulationRunResponse } from '@/types/api';
import { DisclosureCallout, LevelBadge, PageHeader, Panel } from '@/components/ui';
import type { CameraPresetKey, HardwarePartKey } from './RoadsideUnitScene';

const LazyScene = lazy(() =>
  import('./RoadsideUnitScene').then((m) => ({ default: m.RoadsideUnitScene })),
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

const COMPONENT_INFO: Record<
  HardwarePartKey,
  { name: string; role: string; pocNote: string }
> = {
  pole: {
    name: 'Mounting Pole & Concrete Base',
    role: 'Elevates the LED board, solar array, and weatherproof controller box clear of shoulder brush and splashback.',
    pocNote: 'Illustrative geometry only. Wind loading, foundation depth, and road setback require structural engineering sign-off.',
  },
  solar: {
    name: 'Solar Panel & Adjustable Bracket',
    role: 'Charges the internal battery bank for autonomous off-grid rural-corridor operation.',
    pocNote: 'Panel sizing, tilt angle, and battery autonomy days require local insolation study prior to field build.',
  },
  enclosure: {
    name: 'Weatherproof Enclosure / ESP32 Controller',
    role: 'Houses the microcontroller running local Level 0–2 logic, power regulation, battery, and store-and-forward queue.',
    pocNote: 'Bench demonstrator uses an ESP32 and low-voltage battery. IP-rating, lightning surge protection, and thermal management need engineering review.',
  },
  led_board: {
    name: 'LED / P10 Message Board',
    role: 'Displays live measured approach speed, segment limit, SLOW DOWN, DANGER AHEAD, THANK YOU, or static CAUTION.',
    pocNote: 'Brightness dimming for night glare avoidance must be validated during authority review.',
  },
  strobe: {
    name: 'Strobe Beacon & Buzzer Grille',
    role: 'Provides Level 2 high-conspicuity visual pulse and rate-limited audio alarm with cooldown & quiet-hours suppression.',
    pocNote: 'Simulated safely in software. Audible output respects community noise limits.',
  },
  gates: {
    name: 'Close Optical Speed Pair (Gate A & Gate B)',
    role: 'Measures elapsed transit time Δt over a known short separation to compute approach speed: (distance_m / elapsed_s) × 3.6.',
    pocNote: 'Tabletop demo uses calibrated IR break-beam gates. Public-road units require validated sensing hardware.',
  },
  response_check: {
    name: 'Downstream Response-Check Sensor (100–150 m)',
    role: 'Distinct sensor zone downstream of the warning sign checking whether a vehicle slowed to ≤ limit or ignored the advisory.',
    pocNote: 'Shown at compressed conceptual scale in 3D. Physical build uses a separate calibrated speed pair or validated radar.',
  },
  sensors: {
    name: 'LDR Ambient Light & PIR/Thermal Housing',
    role: 'Estimates dusk/low-light conditions (LDR) and detects vulnerable road users near the crossing zone (PIR/thermal concept).',
    pocNote: 'No cameras, no number-plate recognition (ANPR), and no personal data collected.',
  },
  crossing: {
    name: 'Conflict / Pedestrian Crossing Zone',
    role: 'Represents rural market, school, or cattle crossing areas feeding the P (vulnerable road user) risk factor.',
    pocNote: 'Illustrative scene prop only.',
  },
};

function StaticSchematicFallback({ boardMessage }: { boardMessage: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center rounded-lg border border-dashed border-line-strong bg-slate-900 p-6 text-center text-white">
      <p className="text-sm font-semibold">WebGL 3D View Unavailable — Conceptual Schematic Fallback</p>
      <svg viewBox="0 0 640 240" className="mt-4 w-full max-w-xl" aria-label="Roadside safety unit schematic">
        <rect x="0" y="170" width="640" height="60" fill="#1e293b" />
        <line x1="0" y1="200" x2="640" y2="200" stroke="#94a3b8" strokeDasharray="16 10" strokeWidth="3" />
        <rect x="305" y="45" width="12" height="125" fill="#64748b" />
        <rect x="260" y="25" width="100" height="22" fill="#2563eb" transform="rotate(-12 310 36)" />
        <rect x="245" y="75" width="130" height="44" fill="#0f172a" stroke="#475569" strokeWidth="2" />
        <text x="310" y="102" fill="#fb923c" fontSize="10" textAnchor="middle" fontFamily="monospace">
          {boardMessage.slice(0, 22)}
        </text>
        <circle cx="110" cy="180" r="8" fill="#38bdf8" />
        <text x="110" y="160" fill="#93c5fd" fontSize="10" textAnchor="middle">Gate A</text>
        <circle cx="180" cy="180" r="8" fill="#38bdf8" />
        <text x="180" y="160" fill="#93c5fd" fontSize="10" textAnchor="middle">Gate B</text>
        <circle cx="520" cy="180" r="8" fill="#34d399" />
        <text x="520" y="160" fill="#6ee7b7" fontSize="10" textAnchor="middle">Check +120m*</text>
      </svg>
      <p className="mt-2 text-xs text-slate-400">
        *Compressed schematic layout. Hardware dimensions and placement require engineering review.
      </p>
    </div>
  );
}

export function HardwareLabPage({
  reducedMotion,
  latestSim,
  onSimResult,
  onDataChanged,
}: {
  reducedMotion: boolean;
  latestSim: SimulationRunResponse | null;
  onSimResult: (res: SimulationRunResponse) => void;
  onDataChanged: () => void;
}) {
  const [exploded, setExploded] = useState(false);
  const [nightMode, setNightMode] = useState(false);
  const [showLabels, setShowLabels] = useState(true);
  const [showBeams, setShowBeams] = useState(true);
  const [selectedPart, setSelectedPart] = useState<HardwarePartKey>('led_board');
  const [cameraPreset, setCameraPreset] = useState<CameraPresetKey>('hero');
  const [vehicleTrigger, setVehicleTrigger] = useState(0);
  const [resetSignal, setResetSignal] = useState(0);
  const [running, setRunning] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const webglSupported = (() => {
    try {
      const c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
    } catch {
      return false;
    }
  })();

  const activeEvt = latestSim?.event ?? null;
  const boardMessage = activeEvt?.board_message ?? '40 KM/H | LIMIT 40 | READY';
  const alertLevel = activeEvt?.alert_level ?? 0;
  const strobeActive = activeEvt?.strobe_active ?? false;
  const buzzerActive = activeEvt?.buzzer_active ?? false;
  const sensorFault = activeEvt?.sensor_fault ?? false;
  const driverResponse = activeEvt?.driver_response ?? 'ignores';

  const runHardwareScenario = async () => {
    if (running) return;
    setRunning(true);
    setApiError(null);
    setVehicleTrigger((v) => v + 1);
    try {
      const res = await api.runSimulation({
        segment_id: 'seg-village-xing',
        speed_kmh: 78,
        speed_limit_kmh: 40,
        geometry_type: 'village_crossing',
        visibility_pct: nightMode ? 20 : 45,
        pedestrian_present: true,
        animal_present: false,
        near_miss_count: 2,
        driver_response: 'ignores',
        warning_mode: 'on',
        scenario_name: 'Hardware Lab 3D Scenario (78 vs 40)',
      });
      onSimResult(res);
      onDataChanged();
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to call simulation API.');
    } finally {
      setRunning(false);
    }
  };

  const partInfo = COMPONENT_INFO[selectedPart];

  return (
    <div>
      <PageHeader
        title="Hardware Lab (Interactive 3D)"
        description="Procedural Three.js design visualisation of the solar-powered roadside unit. Wired directly to the backend simulation API."
        actions={
          <>
            <button
              type="button"
              onClick={() => setVehicleTrigger((v) => v + 1)}
              className="inline-flex items-center gap-1.5 rounded-md border border-line bg-white px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted"
            >
              Send demo vehicle
            </button>
            <button
              type="button"
              disabled={running}
              onClick={() => void runHardwareScenario()}
              className="inline-flex items-center gap-1.5 rounded-md bg-action px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-action-hover disabled:opacity-60"
            >
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              {running ? 'Running…' : 'Run hardware scenario'}
            </button>
          </>
        }
      />

      <div className="mb-4">
        <DisclosureCallout tone="amber">
          <strong>Conceptual model only (not certified CAD):</strong> Dimensions, structural loading,
          weatherproofing, electrical protection, solar sizing, and road placement require qualified
          engineering and road-authority approval before any physical deployment. Downstream
          response-check sensor (100–150 m) is drawn at compressed scale.
        </DisclosureCallout>
      </div>

      {apiError && (
        <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-900">
          {apiError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <div className="overflow-hidden rounded-lg border border-line bg-surface">
            {/* 3D Viewport Toolbar */}
            <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5 text-xs">
              <button
                type="button"
                onClick={() => setExploded((v) => !v)}
                aria-pressed={exploded}
                className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 font-medium ${
                  exploded ? 'border-action bg-action-soft text-action' : 'border-line text-ink-secondary hover:bg-surface-muted'
                }`}
              >
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                Exploded view
              </button>
              <button
                type="button"
                onClick={() => setNightMode((v) => !v)}
                aria-pressed={nightMode}
                className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 font-medium ${
                  nightMode ? 'border-navy-900 bg-navy-900 text-white' : 'border-line text-ink-secondary hover:bg-surface-muted'
                }`}
              >
                {nightMode ? <Moon className="h-3.5 w-3.5" aria-hidden="true" /> : <Sun className="h-3.5 w-3.5" aria-hidden="true" />}
                {nightMode ? 'Night' : 'Day'}
              </button>
              <button
                type="button"
                onClick={() => setShowLabels((v) => !v)}
                aria-pressed={showLabels}
                className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 font-medium ${
                  showLabels ? 'border-action bg-action-soft text-action' : 'border-line text-ink-secondary hover:bg-surface-muted'
                }`}
              >
                <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                Labels
              </button>
              <button
                type="button"
                onClick={() => setShowBeams((v) => !v)}
                aria-pressed={showBeams}
                className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 font-medium ${
                  showBeams ? 'border-action bg-action-soft text-action' : 'border-line text-ink-secondary hover:bg-surface-muted'
                }`}
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                Sensor beams
              </button>
              <button
                type="button"
                onClick={() => {
                  setCameraPreset('hero');
                  setResetSignal((v) => v + 1);
                }}
                className="ml-auto inline-flex items-center gap-1 rounded border border-line px-2.5 py-1 font-medium text-ink-secondary hover:bg-surface-muted"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset camera
              </button>
            </div>

            {/* Camera Viewpoint Presets */}
            <div className="flex flex-wrap items-center gap-1.5 border-b border-line bg-surface-muted/60 px-4 py-1.5 text-[11px]">
              <Camera className="mr-1 h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
              <span className="mr-1 font-medium text-ink-muted">Camera:</span>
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
                  className={`rounded px-2 py-0.5 font-medium transition-colors ${
                    cameraPreset === key
                      ? 'bg-navy-900 text-white'
                      : 'text-ink-secondary hover:bg-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="relative isolate h-[480px] w-full overflow-hidden sm:h-[560px]">
              {!webglSupported ? (
                <StaticSchematicFallback boardMessage={boardMessage} />
              ) : (
                <WebGLErrorBoundary fallback={<StaticSchematicFallback boardMessage={boardMessage} />}>
                  <Suspense
                    fallback={
                      <div className="flex h-full items-center justify-center bg-slate-900 text-xs text-slate-300">
                        Loading procedural 3D hardware scene…
                      </div>
                    }
                  >
                    <LazyScene
                      boardMessage={boardMessage}
                      alertLevel={alertLevel}
                      strobeActive={strobeActive}
                      buzzerActive={buzzerActive}
                      sensorFault={sensorFault}
                      driverResponse={driverResponse}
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
            <div className="border-t border-line bg-surface-muted px-4 py-2 text-[11px] text-ink-muted">
              Drag to orbit · Scroll to zoom · Right-click to pan · Click any assembly to inspect specifications below.
            </div>
          </div>
        </div>

        {/* Component Details & Live State */}
        <div className="space-y-5 lg:col-span-4">
          <Panel title="Current Simulated Output" subtitle="Synced with Live Simulation API">
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-ink-muted">Alert level</span>
                <LevelBadge level={alertLevel} sensorFault={sensorFault} />
              </div>
              <div className="led-matrix-bg rounded-md border border-slate-700 p-3 text-center font-mono text-xs font-semibold text-orange-300">
                {boardMessage}
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Strobe beacon</span>
                <span className="font-semibold text-ink">{strobeActive ? 'Active (pulsing)' : 'Idle'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Risk score</span>
                <span className="font-mono font-semibold text-ink">
                  {activeEvt?.risk_score !== null && activeEvt?.risk_score !== undefined
                    ? `${activeEvt.risk_score.toFixed(1)} / 100`
                    : 'Not yet run'}
                </span>
              </div>
            </div>
          </Panel>

          <Panel title="Component Inspector" subtitle="Select a part in 3D or from the list">
            <div className="mb-3 flex flex-wrap gap-1.5">
              {(Object.keys(COMPONENT_INFO) as HardwarePartKey[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedPart(key)}
                  className={`rounded border px-2 py-1 text-[11px] font-medium ${
                    selectedPart === key
                      ? 'border-action bg-action text-white'
                      : 'border-line bg-surface text-ink-secondary hover:bg-surface-muted'
                  }`}
                >
                  {COMPONENT_INFO[key].name.split(' ')[0]}
                </button>
              ))}
            </div>
            <div className="space-y-2 rounded-md border border-line bg-surface-muted p-3.5 text-xs">
              <h3 className="font-semibold text-ink">{partInfo.name}</h3>
              <p className="leading-relaxed text-ink-secondary">{partInfo.role}</p>
              <p className="border-t border-line pt-2 text-[11px] text-amber-900">
                {partInfo.pocNote}
              </p>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
