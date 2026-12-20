import { Component, Suspense, lazy, useRef, type MouseEvent, type ReactNode } from 'react';
import {
  ArrowRight,
  BarChart3,
  Box,
  ClipboardCheck,
  Gauge,
  Map as MapIcon,
  Play,
  Radio,
  ShieldAlert,
  WifiOff,
} from 'lucide-react';
import type { RouteKey } from '@/types/api';

const LazyHero3D = lazy(() =>
  import('./HeroScene3D').then((m) => ({ default: m.HeroScene3D })),
);

class HeroFallbackBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full items-center justify-center rounded-xl border border-white/10 bg-navy-900/60 p-6 text-center text-xs text-slate-300">
          Interactive 3D preview requires WebGL. Use the Command Centre and 3D Lab fallback views directly.
        </div>
      );
    }
    return this.props.children;
  }
}

const LOOP_STEPS = [
  {
    num: '01',
    title: 'Warn approaching drivers',
    body: 'A close Gate A / Gate B optical pair computes speed using distance ÷ elapsed seconds × 3.6 and posts a segment-specific SLOW DOWN advisory on the solar LED board.',
    icon: Radio,
    accent: 'text-amber-600 bg-amber-50 border-amber-200',
  },
  {
    num: '02',
    title: 'Force attention when ignored',
    body: 'A separate downstream response-check sensor 100–150 m past the sign checks whether the vehicle slowed. If risk hits 70+ or the warning is ignored, strobe and rate-limited buzzer activate.',
    icon: ShieldAlert,
    accent: 'text-orange-700 bg-orange-50 border-orange-200',
  },
  {
    num: '03',
    title: 'Escalate offline-safe',
    body: 'Extreme speed (≥ 1.5× limit) or repeated Level 2 alarms trigger an additive Level 3 patrol alert. When connectivity drops, messages queue in a store-and-forward outbox until reconnected.',
    icon: WifiOff,
    accent: 'text-red-700 bg-red-50 border-red-200',
  },
  {
    num: '04',
    title: 'Turn risk into permanent fixes',
    body: 'Repeated violations draft evidence-backed road-treatment work orders (rumble strips, lighting, sightline clearance) for authority review, then compare synthetic cohorts in Evidence Mode.',
    icon: ClipboardCheck,
    accent: 'text-blue-700 bg-blue-50 border-blue-200',
  },
];

const WORKED_FACTORS = [
  { code: 'S', label: 'Speed risk (78 vs 40 km/h)', raw: 100, weight: 0.3, contrib: 30, color: 'bg-red-600' },
  { code: 'G', label: 'Geometry (village crossing)', raw: 60, weight: 0.25, contrib: 15, color: 'bg-orange-500' },
  { code: 'V', label: 'Visibility (20% visibility)', raw: 80, weight: 0.15, contrib: 12, color: 'bg-amber-500' },
  { code: 'P', label: 'Vulnerable user (pedestrian)', raw: 100, weight: 0.15, contrib: 15, color: 'bg-blue-600' },
  { code: 'H', label: 'History (2 near-misses)', raw: 66.7, weight: 0.15, contrib: 10, color: 'bg-slate-600' },
];

export function LandingPage({
  onNavigate,
  reducedMotion,
  onStartTutorial,
}: {
  onNavigate: (route: RouteKey) => void;
  reducedMotion: boolean;
  onToggleReducedMotion: () => void;
  onStartTutorial?: () => void;
}) {
  const pointerRef = useRef({ x: 0, y: 0 });

  const handleMouseMove = (e: MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    pointerRef.current.x = Math.max(-1, Math.min(1, nx));
    pointerRef.current.y = Math.max(-1, Math.min(1, -ny));
  };

  return (
    <div
      className={`min-h-screen bg-canvas text-ink ${reducedMotion ? 'reduced-motion' : ''}`}
      onMouseMove={handleMouseMove}
    >
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-navy-950/92 text-slate-100 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between px-5 sm:px-8">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-blue-600 text-white">
              <Gauge className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-sm font-semibold tracking-tight text-white">ROADGUARD AI</span>
            <span className="hidden rounded border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-200 sm:inline">
              Synthetic PoC
            </span>
          </div>

          <nav className="hidden items-center gap-6 text-xs font-medium text-slate-300 md:flex">
            <a href="#loop" className="hover:text-white">How it works</a>
            <a href="#scoring" className="hover:text-white">Risk scoring</a>
            <a href="#modules" className="hover:text-white">Modules</a>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('overview')}
              className="inline-flex items-center gap-1.5 rounded-md bg-action px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-600"
            >
              Open Command Centre
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Full-Bleed Asymmetric Hero with Cursor-Tracked 3D Roadside Unit */}
      <section className="relative overflow-hidden bg-navy-950 text-white">
        <div className="mx-auto grid max-w-[1320px] grid-cols-1 items-center gap-10 px-5 py-16 sm:px-8 lg:min-h-[620px] lg:grid-cols-12 lg:py-20">
          <div className="relative z-10 lg:col-span-6">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-amber-400/35 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-200">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Safer speeds on rural roads and highways
            </div>

            <h1 className="max-w-xl text-4xl font-semibold leading-[1.08] tracking-tight text-white sm:text-5xl">
              Warn early, escalate offline-safe, fix high-risk crossings with evidence.
            </h1>

            <p className="mt-5 max-w-lg text-base leading-relaxed text-slate-300">
              ROADGUARD AI is an offline-capable, solar-powered rural-road safety proof of concept.
              It pairs a conceptual roadside speed-advisory unit with a full command centre to close
              the loop from instant driver warnings to engineering-reviewed road treatments.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              {onStartTutorial && (
                <button
                  type="button"
                  onClick={onStartTutorial}
                  className="inline-flex items-center gap-2 rounded-md bg-amber-500 px-5 py-2.5 text-sm font-semibold text-navy-950 hover:bg-amber-400"
                >
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  Start 2-Min Tutorial
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('simulation')}
                className="inline-flex items-center gap-2 rounded-md border border-white/20 bg-white/5 px-5 py-2.5 text-sm font-medium text-white hover:bg-white/10"
              >
                <Box className="h-4 w-4" aria-hidden="true" />
                Live 3D Simulation
              </button>
            </div>

            <div className="mt-8 grid max-w-lg grid-cols-3 gap-4 border-t border-white/10 pt-6 text-xs">
              <div>
                <div className="font-mono text-lg font-semibold text-white">0–100</div>
                <div className="text-slate-400">Editable risk formula</div>
              </div>
              <div>
                <div className="font-mono text-lg font-semibold text-amber-300">L0 → L3</div>
                <div className="text-slate-400">Additive alert states</div>
              </div>
              <div>
                <div className="font-mono text-lg font-semibold text-emerald-300">Zero PII</div>
                <div className="text-slate-400">No ANPR or cameras</div>
              </div>
            </div>
          </div>

          {/* Cursor-Reactive 3D Object Canvas */}
          <div
            className="relative h-[400px] w-full sm:h-[480px] lg:col-span-6 lg:h-[540px]"
          >
            {/* Subtle radial atmospheric glow behind the unit */}
            <div
              className="pointer-events-none absolute inset-0 rounded-full bg-[radial-gradient(circle_at_center,rgba(245,158,11,0.14)_0%,rgba(29,78,216,0.1)_40%,transparent_72%)]"
              aria-hidden="true"
            />
            <HeroFallbackBoundary>
              <Suspense
                fallback={
                  <div className="flex h-full items-center justify-center text-xs text-slate-400">
                    Loading interactive 3D safety unit…
                  </div>
                }
              >
                <LazyHero3D pointerRef={pointerRef} reducedMotion={reducedMotion} />
              </Suspense>
            </HeroFallbackBoundary>
            <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full border border-white/15 bg-navy-900/80 px-3 py-1 text-[11px] text-slate-300 backdrop-blur">
              Move your cursor to tilt and illuminate the conceptual roadside unit
            </div>
          </div>
        </div>
      </section>

      {/* Honest Scope Ribbon */}
      <div className="border-b border-amber-200 bg-amber-50 px-5 py-3 text-center text-xs text-amber-950">
        <strong>Proof-of-concept disclosure:</strong> All telemetry, map coordinates, alert
        deliveries, and before/after cohorts inside this app are <strong>SYNTHETIC / DEMO DATA</strong>.
        No live roadside sensors, real SMS/Telegram gateways, or public-road deployments exist.
      </div>

      {/* 4-Stage Closed Loop Sequence */}
      <section id="loop" className="mx-auto max-w-[1320px] px-5 py-16 sm:px-8 lg:py-20">
        <div className="max-w-2xl">
          <h2 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            One closed loop from roadside detection to safer road geometry
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-ink-secondary">
            Most rural speed signs only blink and forget. ROADGUARD AI simulates how a single
            low-cost solar unit handles local decisions offline, flags ignored warnings downstream,
            and builds an evidence trail for permanent civil-engineering fixes.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
          {LOOP_STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <div
                key={step.num}
                className="flex flex-col rounded-lg border border-line bg-surface p-5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-ink-muted">{step.num}</span>
                  <span className={`flex h-8 w-8 items-center justify-center rounded-md border ${step.accent}`}>
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
                <h3 className="mt-4 text-sm font-semibold text-ink">{step.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-ink-secondary">{step.body}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Transparent Risk Scoring Showcase */}
      <section id="scoring" className="border-y border-line bg-surface py-16 lg:py-20">
        <div className="mx-auto grid max-w-[1320px] grid-cols-1 items-center gap-10 px-5 sm:px-8 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <h2 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              Transparent prototype risk formula, editable in real time
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
              Instead of a black-box score, every vehicle event prints its exact weighted factor
              breakdown. All weights and thresholds are documented prototype assumptions — never
              presented as a probability of a crash.
            </p>
            <div className="mt-5 rounded-md border border-line bg-surface-muted p-4 font-mono text-xs text-ink">
              R = 0.30·S + 0.25·G + 0.15·V + 0.15·P + 0.15·H
            </div>
            <button
              type="button"
              onClick={() => onNavigate('simulation')}
              className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-action hover:underline"
            >
              Test this scenario in Live 3D Simulation
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="rounded-xl border border-line bg-canvas p-6 lg:col-span-7">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-2 border-b border-line pb-4">
              <div>
                <div className="text-xs font-medium text-ink-muted">Worked example (reproducible in simulator)</div>
                <div className="mt-0.5 text-base font-semibold text-ink">
                  Kaveri Village Crossing · 78 vs 40 km/h
                </div>
              </div>
              <div className="text-right">
                <div className="font-mono text-3xl font-bold tabular-nums text-alarm">82.0</div>
                <div className="text-[11px] font-semibold text-alarm">HIGH RISK (L3 additive)</div>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              {WORKED_FACTORS.map((f) => (
                <div key={f.code}>
                  <div className="mb-1 flex justify-between">
                    <span className="font-medium text-ink">
                      <span className="mr-1.5 font-mono text-ink-muted">{f.code}</span>
                      {f.label}
                    </span>
                    <span className="font-mono tabular-nums text-ink-secondary">
                      {f.raw} × {f.weight.toFixed(2)} = <strong className="text-ink">+{f.contrib}</strong>
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                    <div
                      className={`h-full rounded-full ${f.color}`}
                      style={{ width: `${Math.min(100, f.raw)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Direct Module Gateways */}
      <section id="modules" className="mx-auto max-w-[1320px] px-5 py-16 sm:px-8 lg:py-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-xl">
            <h2 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              Explore the working prototype
            </h2>
            <p className="mt-2 text-sm text-ink-secondary">
              Every module runs locally against a persistent FastAPI + SQLite backend with zero
              external API keys required.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('overview')}
            className="inline-flex items-center gap-1.5 rounded-md bg-navy-900 px-4 py-2 text-xs font-semibold text-white hover:bg-navy-800"
          >
            Enter Command Centre
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              route: 'simulation' as RouteKey,
              title: 'Live 3D Simulation',
              desc: 'Unified demo stage: run scenarios, watch Gate A/B, LED board, strobe & ESP32 enclosure react live.',
              icon: Box,
            },
            {
              route: 'work-orders' as RouteKey,
              title: 'Work Orders',
              desc: 'Generate evidence-backed road treatment drafts for engineering and panchayat review.',
              icon: ClipboardCheck,
            },
            {
              route: 'map' as RouteKey,
              title: 'Road Network Map',
              desc: 'Inspect illustrative corridor nodes with automatic local SVG schematic fallback offline.',
              icon: MapIcon,
            },
            {
              route: 'evidence' as RouteKey,
              title: 'Evidence Mode',
              desc: 'Compare synthetic baseline vs intervention mean, median, and P85 speeds with CSV export.',
              icon: BarChart3,
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => onNavigate(item.route)}
                className="group flex flex-col items-start rounded-lg border border-line bg-surface p-5 text-left transition-colors hover:border-action hover:bg-action-soft/30"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-md border border-line bg-surface-muted text-navy-900 group-hover:border-action/30 group-hover:bg-white group-hover:text-action">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-sm font-semibold text-ink">{item.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">{item.desc}</p>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-action">
                  Open module
                  <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Honest Footer */}
      <footer className="border-t border-line bg-navy-950 px-5 py-8 text-xs text-slate-400 sm:px-8">
        <div className="mx-auto flex max-w-[1320px] flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <span className="font-semibold text-white">ROADGUARD AI</span> · Rural-road safety
            software PoC (MIT License)
          </div>
          <div className="max-w-xl text-left sm:text-right">
            Synthetic demo data only. Conceptual 3D model — not certified CAD. Physical roadside
            installations require road-authority and panchayat engineering approvals.
          </div>
        </div>
      </footer>
    </div>
  );
}
