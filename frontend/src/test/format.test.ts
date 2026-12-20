import { describe, expect, it } from 'vitest';
import { levelBadgeClasses, riskColorHex, statusPillClasses, formatAge } from '@/lib/format';

describe('ROADGUARD formatting & risk helpers', () => {
  it('maps risk scores to consistent semantic colors', () => {
    expect(riskColorHex(null)).toBe('#64748b');
    expect(riskColorHex(39.9)).toBe('#15803d');
    expect(riskColorHex(40)).toBe('#b45309');
    expect(riskColorHex(69.9)).toBe('#b45309');
    expect(riskColorHex(70)).toBe('#c2410c');
    expect(riskColorHex(82)).toBe('#c2410c');
  });

  it('returns accessible labels for all alert levels and sensor fault', () => {
    expect(levelBadgeClasses(0).label).toBe('L0 Normal');
    expect(levelBadgeClasses(1).label).toBe('L1 Advisory');
    expect(levelBadgeClasses(2).label).toBe('L2 Alarm');
    expect(levelBadgeClasses(3).label).toBe('L3 Escalation');
    expect(levelBadgeClasses(2, true).label).toBe('Caution (Fault)');
  });

  it('formats heartbeat ages and status pills cleanly', () => {
    expect(formatAge(25)).toBe('25s ago');
    expect(formatAge(120)).toBe('2m ago');
    expect(statusPillClasses('healthy')).toContain('green');
    expect(statusPillClasses('queued_offline')).toContain('amber');
    expect(statusPillClasses('sensor_fault')).toContain('red');
  });
});
