/** 全局调色板。 */

export const PALETTE = {
  teamPlayer: '#3fa9f5',
  teamPlayerDark: '#1c5c96',
  teamPlayerLight: '#9fd8ff',
  teamAi: '#f2544b',
  teamAiDark: '#96302c',
  teamAiLight: '#ffb3ad',

  outline: '#161a26',
  skin: '#e8b98a',
  skinDark: '#c08f62',
  hair: '#7a4a22',
  white: '#eef3ff',
  gray: '#6b7280',
  grayDark: '#3f4657',

  gold: '#f2c14e',
  goldDark: '#a87c22',
  hpFull: '#4ade80',
  hpLow: '#f87171',
} as const;

export function teamColor(team: number): string {
  return team === 0 ? PALETTE.teamPlayer : PALETTE.teamAi;
}

export function teamDark(team: number): string {
  return team === 0 ? PALETTE.teamPlayerDark : PALETTE.teamAiDark;
}

export function teamLight(team: number): string {
  return team === 0 ? PALETTE.teamPlayerLight : PALETTE.teamAiLight;
}
