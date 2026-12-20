import type { GeometryType } from '@/types/api';

export const GEOMETRY_LABELS: Record<GeometryType, string> = {
  straight: 'Straight highway',
  village_crossing: 'Village crossing',
  steep_descent: 'Steep descent',
  blind_curve: 'Blind curve',
};

export function formatTimeShort(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatAge(seconds: number): string {
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}m ago`;
  return `${(seconds / 3600).toFixed(1)}h ago`;
}

export function levelBadgeClasses(level: number, sensorFault = false): {
  bg: string;
  text: string;
  border: string;
  label: string;
} {
  if (sensorFault) {
    return {
      bg: 'bg-slate-100',
      text: 'text-slate-800',
      border: 'border-slate-300',
      label: 'Caution (Fault)',
    };
  }
  switch (level) {
    case 3:
      return {
        bg: 'bg-red-50',
        text: 'text-red-800',
        border: 'border-red-200',
        label: 'L3 Escalation',
      };
    case 2:
      return {
        bg: 'bg-orange-50',
        text: 'text-orange-800',
        border: 'border-orange-200',
        label: 'L2 Alarm',
      };
    case 1:
      return {
        bg: 'bg-amber-50',
        text: 'text-amber-800',
        border: 'border-amber-200',
        label: 'L1 Advisory',
      };
    default:
      return {
        bg: 'bg-green-50',
        text: 'text-green-800',
        border: 'border-green-200',
        label: 'L0 Normal',
      };
  }
}

export function riskColorHex(score: number | null): string {
  if (score === null) return '#64748b';
  if (score >= 70) return '#c2410c';
  if (score >= 40) return '#b45309';
  return '#15803d';
}

export function statusPillClasses(status: string): string {
  switch (status) {
    case 'healthy':
    case 'simulated_delivered':
    case 'Completed':
      return 'bg-green-50 text-green-800 border-green-200';
    case 'offline':
    case 'queued_offline':
    case 'pending':
    case 'Awaiting Authority Review':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'fault':
    case 'sensor_fault':
    case 'tamper':
    case 'Rejected':
      return 'bg-red-50 text-red-800 border-red-200';
    case 'Approved for Planning':
    case 'escalated':
      return 'bg-blue-50 text-blue-800 border-blue-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}
