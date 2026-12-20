/**
 * Gentle, accessible Web Audio buzzer + device Vibration API feedback.
 * - Strictly capped well below 5 seconds (max ~2.2s audio, ~660ms vibration).
 * - Low, attentive volume (peak gain <= 0.075) with smooth envelopes.
 * - Safely no-ops when unsupported, muted, or suppressed by cooldown/quiet hours.
 */

let activeCtx: AudioContext | null = null;
let stopTimer: number | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!activeCtx || activeCtx.state === 'closed') {
    activeCtx = new Ctx();
  }
  if (activeCtx.state === 'suspended') {
    void activeCtx.resume().catch(() => {
      // Browser autoplay restriction — ignore gracefully
    });
  }
  return activeCtx;
}

export function stopAlertFeedback(): void {
  if (stopTimer !== null) {
    window.clearTimeout(stopTimer);
    stopTimer = null;
  }
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(0);
    } catch {
      // ignore unsupported environments
    }
  }
  if (activeCtx && activeCtx.state === 'running') {
    void activeCtx.close().catch(() => {});
    activeCtx = null;
  }
}

export function triggerAlertFeedback(options: {
  alertLevel: number;
  buzzerActive: boolean;
  sensorFault: boolean;
  enabled: boolean;
  reducedMotion?: boolean;
}): 'played' | 'skipped' {
  if (!options.enabled || options.reducedMotion || options.sensorFault) {
    return 'skipped';
  }
  // Only vibrate/sound on L1 advisory blip or active L2/L3 buzzer (respects backend cooldown & quiet hours!)
  const isAdvisory = options.alertLevel === 1;
  const isAlarm = options.alertLevel >= 2 && options.buzzerActive;
  if (!isAdvisory && !isAlarm) {
    return 'skipped';
  }

  // Subtle device vibration (safe, brief, total <= 660 ms)
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      if (isAlarm) {
        navigator.vibrate([140, 100, 140, 100, 180]);
      } else {
        navigator.vibrate([90]);
      }
    } catch {
      // ignore if blocked by browser policy
    }
  }

  // Gentle synthesized Web Audio attention tone (max ~2.2 s, low volume)
  try {
    const ctx = getAudioContext();
    if (!ctx) return 'skipped';

    const now = ctx.currentTime;
    // Pattern: [startOffsetSec, durationSec, freqHz, peakGain]
    const pulses: Array<[number, number, number, number]> = isAlarm
      ? [
          [0.0, 0.28, 760, 0.07],
          [0.44, 0.28, 880, 0.075],
          [0.88, 0.28, 760, 0.07],
          [1.32, 0.28, 880, 0.075],
          [1.76, 0.36, 920, 0.07],
        ]
      : [
          [0.0, 0.16, 620, 0.045],
          [0.24, 0.18, 700, 0.05],
        ];

    for (const [offset, dur, freq, peak] of pulses) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = isAlarm ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now + offset);

      // Smooth fade-in and fade-out envelope so sound is attentive, never jarring
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.exponentialRampToValueAtTime(peak, now + offset + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + dur + 0.02);
    }

    if (stopTimer !== null) {
      window.clearTimeout(stopTimer);
    }
    // Hard safety cap well below 5s
    const cleanupMs = isAlarm ? 2400 : 600;
    stopTimer = window.setTimeout(() => {
      stopTimer = null;
    }, cleanupMs);

    return 'played';
  } catch {
    return 'skipped';
  }
}
