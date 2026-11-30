export type UnitSystem = 'imperial' | 'metric';

const LBS_PER_KG = 2.20462;
const CM_PER_IN  = 2.54;

export function lbsToKg(lbs: number): number {
  return Math.round((lbs / LBS_PER_KG) * 10) / 10;
}

export function kgToLbs(kg: number): number {
  return Math.round(kg * LBS_PER_KG * 10) / 10;
}

export function ftInToCm(ft: number, inches: number): number {
  return Math.round((ft * 12 + inches) * CM_PER_IN);
}

export function cmToFtIn(cm: number): { ft: number; inches: number } {
  const totalIn = cm / CM_PER_IN;
  const ft      = Math.floor(totalIn / 12);
  const inches  = Math.round(totalIn % 12);
  return { ft, inches };
}

export function weightLabel(system: UnitSystem): string {
  return system === 'imperial' ? 'lbs' : 'kg';
}

export function heightLabel(system: UnitSystem): string {
  return system === 'imperial' ? 'ft / in' : 'cm';
}
