import type { Discipline } from '../types'

export const DISCIPLINE_COLORS: Record<Discipline, string> = {
  structural: '#E63946',
  architectural: '#457B9D',
  mep_mechanical: '#F4A261',
  mep_electrical: '#E9C46A',
  mep_plumbing: '#2A9D8F',
  civil: '#6B4226',
  construction_mgmt: '#8338EC',
  bim_digital: '#FF006E',
  general: '#AAAAAA',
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
