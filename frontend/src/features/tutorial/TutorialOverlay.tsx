import { Pause, Play, SkipForward, X } from 'lucide-react';
import { TUTORIAL_TOTAL_SECONDS, type TutorialStep } from './tutorialSteps';

function formatClock(sec: number): string {
  const clamped = Math.max(0, Math.min(TUTORIAL_TOTAL_SECONDS, Math.floor(sec)));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const PHASE_STYLES: Record<TutorialStep['phase'], string> = {
  'THE PROBLEM': 'bg-amber-500 text-navy-950',
  'THE SOLUTION': 'bg-blue-600 text-white',
  'IMPACT & NEXT': 'bg-emerald-600 text-white',
};

/**
 * Slim single-line floating bar so your screen recording shows the full product,
 * NEVER blocking the 3D scene or clipping off the viewport edge.
 */
export function TutorialOverlay({
  step,
  elapsedSec,
  paused,
  finished,
  onTogglePause,
  onSkipNext,
  onRestart,
  onClose,
}: {
  step: TutorialStep;
  stepIndex: number;
  totalSteps: number;
  elapsedSec: number;
  paused: boolean;
  finished: boolean;
  onTogglePause: () => void;
  onSkipNext: () => void;
  onRestart: () => void;
  onClose: () => void;
}) {
  const pct = Math.min(100, (elapsedSec / TUTORIAL_TOTAL_SECONDS) * 100);

  return (
    <div
      role="region"
      aria-label="Automated 2-minute tutorial bar"
      className="fixed bottom-3 left-1/2 z-[100] w-[calc(100%-24px)] max-w-2xl -translate-x-1/2 overflow-hidden rounded-full border border-white/20 bg-navy-950/90 text-white shadow-xl backdrop-blur"
    >
      <div className="h-0.5 w-full bg-white/10">
        <div
          className="h-full bg-amber-400 transition-[width] duration-300 ease-linear"
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="flex items-center justify-between gap-3 px-3.5 py-2 text-xs">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide ${PHASE_STYLES[step.phase]}`}
          >
            {step.phase}
          </span>
          <span className="shrink-0 font-mono text-[11px] font-semibold text-amber-300 tabular-nums">
            {formatClock(elapsedSec)}/02:00
          </span>
          <span className="hidden truncate text-[11px] font-medium text-slate-200 sm:inline">
            {step.title}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {finished ? (
            <button
              type="button"
              onClick={onRestart}
              className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-1 text-[10px] font-semibold text-navy-950 hover:bg-amber-400"
            >
              <Play className="h-3 w-3 fill-current" aria-hidden="true" />
              Replay
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onTogglePause}
                className="inline-flex items-center justify-center rounded-full border border-white/20 bg-white/10 p-1.5 text-white hover:bg-white/20"
                aria-label={paused ? 'Resume tutorial' : 'Pause tutorial'}
                title={paused ? 'Resume' : 'Pause'}
              >
                {paused ? <Play className="h-3 w-3 fill-current" /> : <Pause className="h-3 w-3" />}
              </button>
              <button
                type="button"
                onClick={onSkipNext}
                className="inline-flex items-center justify-center rounded-full border border-white/20 bg-white/10 p-1.5 text-white hover:bg-white/20"
                aria-label="Next segment"
                title="Next segment"
              >
                <SkipForward className="h-3 w-3" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center rounded-full p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
            aria-label="Exit tutorial"
            title="Exit"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
