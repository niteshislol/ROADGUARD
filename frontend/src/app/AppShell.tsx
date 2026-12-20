import { useState, type ReactNode } from 'react';
import {
  BarChart3,
  BellRing,
  Box,
  ClipboardList,
  Gauge,
  LayoutDashboard,
  Map as MapIcon,
  Menu,
  Play,
  ShieldAlert,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type { ConnectivityMode, RouteKey } from '@/types/api';

interface NavGroup {
  heading: string;
  items: Array<{ key: RouteKey; label: string; icon: typeof LayoutDashboard }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    heading: 'Demo Tour',
    items: [
      { key: 'overview', label: 'Overview', icon: LayoutDashboard },
      { key: 'simulation', label: 'Live 3D Simulation', icon: Box },
      { key: 'admin', label: 'Admin Panel', icon: BellRing },
      { key: 'map', label: 'Road Network Map', icon: MapIcon },
      { key: 'work-orders', label: 'Work Orders', icon: ClipboardList },
      { key: 'evidence', label: 'Evidence Mode', icon: BarChart3 },
    ],
  },
];

export function AppShell({
  activeRoute,
  onNavigate,
  connectivityMode,
  pendingOutbox,
  unreadL3Count = 0,
  onToggleConnectivity,
  connectivityBusy,
  reducedMotion,
  apiOnline,
  onStartTutorial,
  children,
}: {
  activeRoute: RouteKey;
  onNavigate: (route: RouteKey) => void;
  connectivityMode: ConnectivityMode;
  pendingOutbox: number;
  unreadL3Count?: number;
  onToggleConnectivity: () => void;
  connectivityBusy: boolean;
  reducedMotion: boolean;
  onToggleReducedMotion: () => void;
  apiOnline: boolean;
  onStartTutorial?: () => void;
  children: ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navContent = (
    <div className="flex h-full flex-col bg-navy-900 text-slate-100">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-4">
        <button
          type="button"
          onClick={() => {
            onNavigate('landing');
            setMobileOpen(false);
          }}
          className="flex items-center gap-2.5 text-left"
          title="Return to landing page"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-blue-600 text-white">
            <Gauge className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <div className="text-sm font-semibold tracking-tight text-white">ROADGUARD AI</div>
            <div className="text-[11px] text-slate-400">Home · Rural Safety PoC</div>
          </div>
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded p-1 text-slate-300 hover:bg-white/10 lg:hidden"
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Primary navigation">
        {NAV_GROUPS.map((group) => (
          <div key={group.heading} className="mb-5">
            <div className="mb-1.5 px-2.5 text-[11px] font-medium text-slate-400">
              {group.heading}
            </div>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeRoute === item.key;
                return (
                  <li key={item.key}>
                    <button
                      type="button"
                      onClick={() => {
                        onNavigate(item.key);
                        setMobileOpen(false);
                      }}
                      aria-current={active ? 'page' : undefined}
                      className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[13px] font-medium transition-colors ${
                        active
                          ? 'bg-navy-800 text-white ring-1 ring-white/15'
                          : 'text-slate-300 hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 ${active ? 'text-blue-400' : 'text-slate-400'}`}
                        aria-hidden="true"
                      />
                      <span className="truncate">{item.label}</span>
                      {item.key === 'admin' && unreadL3Count > 0 && (
                        <span className="ml-auto inline-flex min-w-[20px] items-center justify-center rounded-full bg-red-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                          {unreadL3Count}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-white/10 p-4 text-[11px] leading-relaxed text-slate-400">
        Synthetic PoC only. No real road sensors, SMS/Telegram gateways, or personal data.
      </div>
    </div>
  );

  return (
    <div className={`min-h-screen bg-canvas ${reducedMotion ? 'reduced-motion' : ''}`}>
      {/* Desktop fixed left rail */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[244px] lg:block">
        {navContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[260px] max-w-[85vw]">{navContent}</aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex min-h-screen flex-col lg:pl-[244px]">
        <header className="sticky top-0 z-20 border-b border-line bg-surface/95 backdrop-blur">
          {/* Mandatory honest disclosure bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-navy-950 px-4 py-1.5 text-[11px] text-slate-200 sm:px-6">
            <div className="flex items-center gap-2 font-medium">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
              <span>DEMO ENVIRONMENT — synthetic telemetry; no live road devices connected</span>
            </div>
            <span className="hidden text-slate-400 md:inline">
              No ANPR · Anonymous vehicle IDs only · Prototype assumptions editable
            </span>
          </div>

          <div className="flex h-12 items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="rounded-md border border-line p-1.5 text-ink-secondary hover:bg-surface-muted lg:hidden"
                aria-label="Open navigation menu"
              >
                <Menu className="h-4 w-4" />
              </button>
              <span className="text-xs font-medium text-ink-muted">
                Safer Speeds on Rural Roads &amp; Highways
              </span>
            </div>

            <div className="flex items-center gap-2">
              {onStartTutorial && (
                <button
                  type="button"
                  onClick={onStartTutorial}
                  className="inline-flex items-center gap-1.5 rounded-md bg-amber-500 px-2.5 py-1 text-xs font-semibold text-navy-950 hover:bg-amber-400"
                >
                  <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                  <span>2-Min Tutorial</span>
                </button>
              )}
              <button
                type="button"
                disabled={connectivityBusy || !apiOnline}
                onClick={onToggleConnectivity}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium disabled:opacity-50 ${
                  connectivityMode === 'online'
                    ? 'border-green-200 bg-green-50 text-green-900 hover:bg-green-100'
                    : 'border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100'
                }`}
                title="Toggle simulated node-to-cloud link (local web app remains reachable)"
              >
                {connectivityMode === 'online' ? (
                  <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  Node Link: {connectivityMode === 'online' ? 'Online' : 'Offline'}
                  {pendingOutbox > 0 ? ` (${pendingOutbox} queued)` : ''}
                </span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-7">
          <div className="mx-auto max-w-[1380px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
