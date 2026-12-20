/**
 * Deterministic synthetic demo vehicle descriptors for the Admin Panel.
 * Explicitly fictional (NO real ANPR, NO OCR, NO personal/owner data).
 */

export interface DemoVehicleProfile {
  vehicleName: string;
  demoNumber: string;
  colorName: string;
  colorHex: string;
}

const VEHICLE_NAMES = [
  'Rural Utility SUV',
  'Compact Hatchback',
  'Cargo Pickup Van',
  'Intercity Sedan',
  'Village Passenger Van',
  'Touring Crossover',
];

const VEHICLE_COLORS: Array<{ name: string; hex: string }> = [
  { name: 'Ocean Blue', hex: '#0284c7' },
  { name: 'Pearl White', hex: '#e2e8f0' },
  { name: 'Signal Red', hex: '#dc2626' },
  { name: 'Slate Silver', hex: '#64748b' },
  { name: 'Desert Amber', hex: '#d97706' },
  { name: 'Forest Green', hex: '#15803d' },
];

function stableHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function getDemoVehicleProfile(eventId: string, anonId: string): DemoVehicleProfile {
  const hash = stableHash(`${eventId}:${anonId}`);
  const vehicleName = VEHICLE_NAMES[hash % VEHICLE_NAMES.length];
  const color = VEHICLE_COLORS[(hash >> 3) % VEHICLE_COLORS.length];
  const num = String(1000 + (hash % 8999));
  const sector = String(1 + (hash % 9)).padStart(2, '0');

  return {
    vehicleName,
    demoNumber: `DEMO-${sector}-${num}`,
    colorName: color.name,
    colorHex: color.hex,
  };
}
