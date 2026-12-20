import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { getDemoVehicleProfile } from '@/lib/demoVehicle';
import { AppShell } from '@/app/AppShell';
import { LandingPage } from '@/features/landing/LandingPage';
import { OverviewPage } from '@/features/overview/OverviewPage';
import { SimulationStudioPage } from '@/features/simulation/SimulationStudioPage';
import { AdminPanelPage } from '@/features/admin/AdminPanelPage';
import { MapPage } from '@/features/map/MapPage';
import { SegmentsPage } from '@/features/segments/SegmentsPage';
import { EventsPage } from '@/features/events/EventsPage';
import { WorkOrdersPage } from '@/features/work-orders/WorkOrdersPage';
import { EvidencePage } from '@/features/evidence/EvidencePage';
import { DeviceHealthPage } from '@/features/device-health/DeviceHealthPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { TutorialOverlay } from '@/features/tutorial/TutorialOverlay';
import {
  TUTORIAL_STEPS,
  TUTORIAL_TOTAL_SECONDS,
} from '@/features/tutorial/tutorialSteps';
import type { ConnectivityMode, RouteKey, SimulationRunResponse } from '@/types/api';

const VALID_ROUTES: RouteKey[] = [
  'landing',
  'overview',
  'simulation',
  'admin',
  'map',
  'segments',
  'events',
  'work-orders',
  'evidence',
  'hardware-lab',
  'device-health',
  'settings',
];

function routeFromHash(): RouteKey {
  const h = window.location.hash.replace(/^#\/?/, '') as RouteKey;
  if (!h) return 'landing';
  if (h === 'hardware-lab') return 'simulation';
  return VALID_ROUTES.includes(h) ? h : 'landing';
}

export default function App() {
  const [route, setRoute] = useState<RouteKey>(routeFromHash);
  const [connectivityMode, setConnectivityMode] = useState<ConnectivityMode>('online');
  const [pendingOutbox, setPendingOutbox] = useState(0);
  const [unreadL3Count, setUnreadL3Count] = useState(0);
  const [connectivityBusy, setConnectivityBusy] = useState(false);
  const [apiOnline, setApiOnline] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [refreshToken, setRefreshToken] = useState(0);
  const [latestSim, setLatestSim] = useState<SimulationRunResponse | null>(null);
  const [toast, setToast] = useState<{ text: string; isL3?: boolean } | null>(null);

  // Automated 2-minute tutorial state
  const [tutorialActive, setTutorialActive] = useState(false);
  const [tutorialPaused, setTutorialPaused] = useState(false);
  const [tutorialElapsed, setTutorialElapsed] = useState(0);
  const lastAppliedStepRef = useRef<string | null>(null);

  const navigate = useCallback((next: RouteKey) => {
    setRoute(next);
    window.location.hash = next === 'landing' ? '#/' : `#/${next}`;
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const onHash = () => setRoute(routeFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const syncConnectivity = useCallback(async () => {
    try {
      const [h, c] = await Promise.all([api.health(), api.connectivity()]);
      setApiOnline(h.status === 'ok');
      setConnectivityMode(c.mode);
      setPendingOutbox(c.pending_outbox_count);
    } catch {
      setApiOnline(false);
    }
  }, []);

  useEffect(() => {
    void syncConnectivity();
    const timer = window.setInterval(() => void syncConnectivity(), 15000);
    return () => window.clearInterval(timer);
  }, [syncConnectivity, refreshToken]);

  const showToast = useCallback((text: string, isL3 = false) => {
    setToast({ text, isL3 });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 6500);
  }, []);

  // Automated 2-minute tutorial clock
  useEffect(() => {
    if (!tutorialActive || tutorialPaused || tutorialElapsed >= TUTORIAL_TOTAL_SECONDS) return;
    const id = window.setInterval(() => {
      setTutorialElapsed((prev) => Math.min(TUTORIAL_TOTAL_SECONDS, prev + 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [tutorialActive, tutorialPaused, tutorialElapsed]);

  const activeStepIndex = (() => {
    let idx = 0;
    for (let i = 0; i < TUTORIAL_STEPS.length; i++) {
      if (tutorialElapsed >= TUTORIAL_STEPS[i].startSec) idx = i;
    }
    return idx;
  })();
  const activeStep = TUTORIAL_STEPS[activeStepIndex];
  const tutorialFinished = tutorialActive && tutorialElapsed >= TUTORIAL_TOTAL_SECONDS;

  // Auto-navigate AND smoothly auto-scroll to showcase every part of each page
  useEffect(() => {
    if (!tutorialActive) {
      lastAppliedStepRef.current = null;
      return;
    }
    if (lastAppliedStepRef.current === activeStep.id) return;
    lastAppliedStepRef.current = activeStep.id;
    const changingRoute = route !== activeStep.route;
    if (changingRoute) {
      navigate(activeStep.route);
    }

    const scrollTimer = window.setTimeout(
      () => {
        const target = activeStep.scrollTarget;
        if (target === undefined) return;
        if (typeof target === 'string') {
          const el = document.getElementById(target);
          if (el) {
            const top = el.getBoundingClientRect().top + window.scrollY - 88;
            window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
          }
        } else {
          const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
          window.scrollTo({ top: maxScroll * target, behavior: 'smooth' });
        }
      },
      changingRoute ? 220 : 80,
    );
    return () => window.clearTimeout(scrollTimer);
  }, [tutorialActive, activeStep, route, navigate]);

  const startTutorial = useCallback(() => {
    setTutorialElapsed(0);
    setTutorialPaused(false);
    lastAppliedStepRef.current = null;
    setTutorialActive(true);
    navigate('landing');
  }, [navigate]);

  const skipNextTutorialStep = useCallback(() => {
    if (activeStepIndex + 1 < TUTORIAL_STEPS.length) {
      setTutorialElapsed(TUTORIAL_STEPS[activeStepIndex + 1].startSec);
    } else {
      setTutorialElapsed(TUTORIAL_TOTAL_SECONDS);
    }
  }, [activeStepIndex]);

  const handleToggleConnectivity = async () => {
    setConnectivityBusy(true);
    try {
      const next: ConnectivityMode = connectivityMode === 'online' ? 'offline' : 'online';
      const res = await api.setConnectivity(next);
      setConnectivityMode(res.mode);
      setPendingOutbox(res.pending_outbox_count);
      setRefreshToken((t) => t + 1);
      if (next === 'online' && res.replayed_count > 0) {
        showToast(res.simulated_delivery_note);
      } else {
        showToast(
          next === 'offline'
            ? 'Simulated node link set OFFLINE. Local L0–2 still work; L3 escalations queue in outbox.'
            : 'Simulated node link set ONLINE.',
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to toggle connectivity.');
    } finally {
      setConnectivityBusy(false);
    }
  };

  const bumpRefresh = useCallback(() => {
    setRefreshToken((t) => t + 1);
  }, []);

  const handleSimResult = useCallback(
    (res: SimulationRunResponse) => {
      setLatestSim(res);
      if (res.outbox_message) {
        setPendingOutbox((c) => c + 1);
      }
      if (res.event.alert_level >= 3) {
        setUnreadL3Count((c) => c + 1);
        const vp = getDemoVehicleProfile(res.event.id, res.event.anon_vehicle_id);
        showToast(
          `Level 3 Alert sent to Admin Panel: ${vp.vehicleName} (${vp.demoNumber}, ${vp.colorName}) at ${res.event.speed_kmh?.toFixed(0)} km/h.`,
          true,
        );
      }
    },
    [showToast],
  );

  const tutorialDirective =
    tutorialActive && activeStep.simAction
      ? { stepKey: activeStep.id, ...activeStep.simAction }
      : null;

  const overlayNode = tutorialActive ? (
    <TutorialOverlay
      step={activeStep}
      stepIndex={activeStepIndex}
      totalSteps={TUTORIAL_STEPS.length}
      elapsedSec={tutorialElapsed}
      paused={tutorialPaused}
      finished={tutorialFinished}
      onTogglePause={() => setTutorialPaused((p) => !p)}
      onSkipNext={skipNextTutorialStep}
      onRestart={startTutorial}
      onClose={() => setTutorialActive(false)}
    />
  ) : null;

  if (route === 'landing') {
    return (
      <>
        <LandingPage
          onNavigate={navigate}
          reducedMotion={reducedMotion}
          onToggleReducedMotion={() => setReducedMotion((m) => !m)}
          onStartTutorial={startTutorial}
        />
        {overlayNode}
      </>
    );
  }

  return (
    <>
      <AppShell
        activeRoute={route}
        onNavigate={navigate}
        connectivityMode={connectivityMode}
        pendingOutbox={pendingOutbox}
        unreadL3Count={unreadL3Count}
        onToggleConnectivity={() => void handleToggleConnectivity()}
        connectivityBusy={connectivityBusy}
        reducedMotion={reducedMotion}
        onToggleReducedMotion={() => setReducedMotion((m) => !m)}
        apiOnline={apiOnline}
        onStartTutorial={startTutorial}
      >
        {toast && (
          <div
            role="status"
            className={`mb-4 flex flex-wrap items-center justify-between gap-2 rounded-md border px-4 py-2.5 text-xs font-medium ${
              toast.isL3
                ? 'border-red-300 bg-red-50 text-red-950'
                : 'border-blue-200 bg-blue-50 text-blue-950'
            }`}
          >
            <span>{toast.text}</span>
            {toast.isL3 && (
              <button
                type="button"
                onClick={() => navigate('admin')}
                className="rounded bg-red-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-800"
              >
                Open Admin Panel
              </button>
            )}
          </div>
        )}

        {route === 'overview' && <OverviewPage onNavigate={navigate} refreshToken={refreshToken} />}
        {(route === 'simulation' || route === 'hardware-lab') && (
          <SimulationStudioPage
            reducedMotion={reducedMotion}
            onDataChanged={bumpRefresh}
            onResetComplete={() => {
              setLatestSim(null);
              bumpRefresh();
            }}
            latestSim={latestSim}
            onSimResult={handleSimResult}
            tutorialDirective={tutorialDirective}
            onOpenAdmin={() => navigate('admin')}
          />
        )}
        {route === 'admin' && (
          <AdminPanelPage
            refreshToken={refreshToken}
            onNavigate={navigate}
            onAcknowledgeAll={() => setUnreadL3Count(0)}
          />
        )}
        {route === 'map' && (
          <MapPage
            connectivityMode={connectivityMode}
            refreshToken={refreshToken}
            forceSchematic={tutorialActive && !!activeStep.mapSchematic}
          />
        )}
        {route === 'segments' && <SegmentsPage refreshToken={refreshToken} onDataChanged={bumpRefresh} />}
        {route === 'events' && <EventsPage refreshToken={refreshToken} />}
        {route === 'work-orders' && (
          <WorkOrdersPage refreshToken={refreshToken} onDataChanged={bumpRefresh} />
        )}
        {route === 'evidence' && <EvidencePage refreshToken={refreshToken} />}
        {route === 'device-health' && (
          <DeviceHealthPage refreshToken={refreshToken} onDataChanged={bumpRefresh} />
        )}
        {route === 'settings' && <SettingsPage onDataChanged={bumpRefresh} />}
      </AppShell>
      {overlayNode}
    </>
  );
}
