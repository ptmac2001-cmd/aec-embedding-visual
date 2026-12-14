import type { Discipline } from '../types'

// Saturated neon-on-void palette — designed for additive blending + bloom,
// where dense clusters stack brightness into glowing nebula cores.
export const DISCIPLINE_COLORS: Record<Discipline, string> = {
  architectural: '#4dc3ff',
  interiors: '#b6f04a',
  structural: '#ff4d5e',
  mechanical: '#ff9f43',
  electrical: '#ffe066',
  plumbing: '#2ee6a8',
  civil: '#c98f5e',
  construction: '#9d6bff',
  bim_digital: '#ff5ad1',
  general: '#8fa3bf',
  query: '#FFFFFF',
}

export const DISCIPLINE_LABELS: Record<Discipline, string> = {
  architectural: 'Architectural',
  interiors: 'Interiors',
  structural: 'Structural',
  mechanical: 'Mechanical',
  electrical: 'Electrical',
  plumbing: 'Plumbing',
  civil: 'Civil / Site',
  construction: 'Construction',
  bim_digital: 'BIM / Digital',
  general: 'General',
  query: 'Search Query',
}

/** The disciplines a term can have, in legend order. */
export const DISCIPLINES: Exclude<Discipline, 'query'>[] = [
  'architectural',
  'interiors',
  'structural',
  'mechanical',
  'electrical',
  'plumbing',
  'civil',
  'construction',
  'bim_digital',
  'general',
]

export function hexToRgb(hex: string): [number, number, number] {
  const r = parseInt(hex.slice(1, 3), 16) / 255
  const g = parseInt(hex.slice(3, 5), 16) / 255
  const b = parseInt(hex.slice(5, 7), 16) / 255
  return [r, g, b]
}

export function getDisciplineColor(discipline: string): string {
  return DISCIPLINE_COLORS[discipline as Discipline] ?? DISCIPLINE_COLORS.general
}

export function getDisciplineLabel(discipline: string): string {
  return DISCIPLINE_LABELS[discipline as Discipline] ?? discipline
}
