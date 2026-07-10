import type { Discipline } from '../types'

// Saturated neon-on-void palette — designed for additive blending + bloom,
// where dense clusters stack brightness into glowing nebula cores.
export const DISCIPLINE_COLORS: Record<Discipline, string> = {
  structural: '#ff4d5e',
  architectural: '#4dc3ff',
  mep_mechanical: '#ff9f43',
  mep_electrical: '#ffe066',
  mep_plumbing: '#2ee6a8',
  civil: '#c98f5e',
  construction_mgmt: '#9d6bff',
  bim_digital: '#ff5ad1',
  general: '#8fa3bf',
  query: '#FFFFFF',
}

export const DISCIPLINE_LABELS: Record<Discipline, string> = {
  structural: 'Structural',
  architectural: 'Architectural',
  mep_mechanical: 'MEP - Mechanical',
  mep_electrical: 'MEP - Electrical',
  mep_plumbing: 'MEP - Plumbing',
  civil: 'Civil / Site',
  construction_mgmt: 'Construction Mgmt',
  bim_digital: 'BIM / Digital',
  general: 'General',
  query: 'Search Query',
}

export function hexToRgb(hex: string): [number, number, number] {
  const r = parseInt(hex.slice(1, 3), 16) / 255
  const g = parseInt(hex.slice(3, 5), 16) / 255
  const b = parseInt(hex.slice(5, 7), 16) / 255
  return [r, g, b]
}

export function getDisciplineColor(discipline: string): string {
  return DISCIPLINE_COLORS[discipline as Discipline] ?? DISCIPLINE_COLORS.general
}
