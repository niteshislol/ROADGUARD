import type { RouteKey } from '@/types/api';
import type { CameraPresetKey, HardwarePartKey } from '@/features/hardware-lab/RoadsideUnitScene';

export interface TutorialStep {
  id: string;
  phase: 'THE PROBLEM' | 'THE SOLUTION' | 'IMPACT & NEXT';
  startSec: number;
  durationSec: number;
  route: RouteKey;
  title: string;
  scrollTarget?: string | number;
  simAction?: {
    presetId?: string;
    run?: boolean;
    camera?: CameraPresetKey;
    exploded?: boolean;
    night?: boolean;
    highlightPart?: HardwarePartKey;
  };
  mapSchematic?: boolean;
}

/** EXACT 120 seconds (2:00) spotlighting Live 3D Simulation (3 runs: Day, Night L3, Slows/THANK YOU). */
export const TUTORIAL_TOTAL_SECONDS = 120;

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'problem-hero',
    phase: 'THE PROBLEM',
    startSec: 0,
    durationSec: 10,
    route: 'landing',
    title: 'Team Robosapiens — The Problem',
    scrollTarget: 0,
  },
  {
    id: 'problem-loop',
    phase: 'THE PROBLEM',
    startSec: 10,
    durationSec: 8,
    route: 'landing',
    title: '4-Step Safety Loop',
    scrollTarget: 'loop',
  },
  {
    id: 'overview-top',
    phase: 'THE SOLUTION',
    startSec: 18,
    durationSec: 6,
    route: 'overview',
    title: 'Road Safety Snapshot',
    scrollTarget: 0,
  },
  {
    id: 'overview-scroll',
    phase: 'THE SOLUTION',
    startSec: 24,
    durationSec: 6,
    route: 'overview',
    title: 'Priority Roads Ranked by Risk',
    scrollTarget: 0.65,
  },
  // Scroll straight to the 3D stage FIRST so the full SUV & hardware are centered!
  {
    id: 'sim-focus-day',
    phase: 'THE SOLUTION',
    startSec: 30,
    durationSec: 4,
    route: 'simulation',
    title: 'Live 3D Stage — Framing Full View',
    scrollTarget: 'sim-stage',
    simAction: {
      presetId: 'normal_highway',
      run: false,
      camera: 'hero',
      exploded: false,
      night: false,
      highlightPart: 'led_board',
    },
  },
  // RUN 1 — Day Mode Normal Highway (L0 SAFE)
  {
    id: 'sim-run-day',
    phase: 'THE SOLUTION',
    startSec: 34,
    durationSec: 11,
    route: 'simulation',
    title: 'Run 1 (Day) — Normal Highway · SAFE',
    scrollTarget: 'sim-stage',
    simAction: {
      presetId: 'normal_highway',
      run: true,
      camera: 'hero',
      exploded: false,
      night: false,
      highlightPart: 'gates',
    },
  },
  // RUN 2 — Night Mode Village Overspeed (78 vs 40 -> 82.0 L3 ALARM)
  {
    id: 'sim-run-night',
    phase: 'THE SOLUTION',
    startSec: 45,
    durationSec: 13,
    route: 'simulation',
    title: 'Run 2 (Night) — 78 vs 40 km/h · 82.0 L3!',
    scrollTarget: 'sim-stage',
    simAction: {
      presetId: 'village_overspeed',
      run: true,
      camera: 'hero',
      exploded: false,
      night: true,
      highlightPart: 'led_board',
    },
  },
  // RUN 3 — Pedestrian/Cattle Crossing (Driver slows -> brake lights + THANK YOU!)
  {
    id: 'sim-run-cattle',
    phase: 'THE SOLUTION',
    startSec: 58,
    durationSec: 11,
    route: 'simulation',
    title: 'Run 3 (Day) — Crossing Slows · THANK YOU',
    scrollTarget: 'sim-stage',
    simAction: {
      presetId: 'vulnerable_crossing',
      run: true,
      camera: 'hero',
      exploded: false,
      night: false,
      highlightPart: 'crossing',
    },
  },
  // Hardware Highlights inside 3D
  {
    id: 'sim-gates',
    phase: 'THE SOLUTION',
    startSec: 69,
    durationSec: 7,
    route: 'simulation',
    title: 'Gate A & Gate B Optical Sensors',
    scrollTarget: 'sim-stage',
    simAction: {
      camera: 'gates',
      exploded: false,
      night: false,
      highlightPart: 'gates',
    },
  },
  {
    id: 'sim-hardware',
    phase: 'THE SOLUTION',
    startSec: 76,
    durationSec: 9,
    route: 'simulation',
    title: 'Solar Panel, Bracket, LED & ESP32',
    scrollTarget: 'sim-stage',
    simAction: {
      camera: 'unit',
      exploded: true,
      night: false,
      highlightPart: 'solar',
    },
  },
  {
    id: 'sim-road',
    phase: 'THE SOLUTION',
    startSec: 85,
    durationSec: 8,
    route: 'simulation',
    title: 'Rumble Strips & +100–150 m Check',
    scrollTarget: 'sim-stage',
    simAction: {
      camera: 'overhead',
      exploded: false,
      night: false,
      highlightPart: 'response_check',
    },
  },
  // Admin Panel showing live L3 alert triggered by Run 2!
  {
    id: 'admin-alert-top',
    phase: 'THE SOLUTION',
    startSec: 93,
    durationSec: 5,
    route: 'admin',
    title: 'Admin Panel — Live Level 3 Alert',
    scrollTarget: 0,
  },
  {
    id: 'admin-alert-scroll',
    phase: 'THE SOLUTION',
    startSec: 98,
    durationSec: 4,
    route: 'admin',
    title: 'Vehicle Name, Demo Tag & Colour',
    scrollTarget: 0.35,
  },
  // Offline Map, Work Orders & Evidence Mode
  {
    id: 'map-offline',
    phase: 'IMPACT & NEXT',
    startSec: 102,
    durationSec: 6,
    route: 'map',
    title: 'Offline Road Network Map (SVG)',
    scrollTarget: 0.25,
    mapSchematic: true,
  },
  {
    id: 'work-orders',
    phase: 'IMPACT & NEXT',
    startSec: 108,
    durationSec: 6,
    route: 'work-orders',
    title: 'Work Orders — Road Upgrades',
    scrollTarget: 0.35,
  },
  {
    id: 'evidence-chart',
    phase: 'IMPACT & NEXT',
    startSec: 114,
    durationSec: 6,
    route: 'evidence',
    title: 'Evidence Mode — Team Robosapiens',
    scrollTarget: 0.45,
  },
];
