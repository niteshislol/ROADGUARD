import { describe, expect, it } from 'vitest';
import { triggerAlertFeedback } from '@/lib/feedback';

describe('triggerAlertFeedback safety guards', () => {
  it('skips audio/vibration when muted, reduced motion, or sensor fault', () => {
    expect(
      triggerAlertFeedback({ alertLevel: 3, buzzerActive: true, sensorFault: false, enabled: false }),
    ).toBe('skipped');
    expect(
      triggerAlertFeedback({ alertLevel: 3, buzzerActive: true, sensorFault: false, enabled: true, reducedMotion: true }),
    ).toBe('skipped');
    expect(
      triggerAlertFeedback({ alertLevel: 3, buzzerActive: true, sensorFault: true, enabled: true }),
    ).toBe('skipped');
  });

  it('skips L2/L3 when backend suppressed the buzzer (cooldown or quiet hours)', () => {
    expect(
      triggerAlertFeedback({ alertLevel: 2, buzzerActive: false, sensorFault: false, enabled: true }),
    ).toBe('skipped');
    expect(
      triggerAlertFeedback({ alertLevel: 0, buzzerActive: false, sensorFault: false, enabled: true }),
    ).toBe('skipped');
  });
});
