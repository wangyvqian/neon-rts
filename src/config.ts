/** 全局配置：地图尺寸、单位数值、经济参数。 */

export const TILE = 16;
export const MAP_W = 96;
export const MAP_H = 64;
export const WORLD_W = TILE * MAP_W;
export const WORLD_H = TILE * MAP_H;

export const VIEW_W = 960;
export const VIEW_H = 600;

export const CAM_ZOOM_MIN = 1;
export const CAM_ZOOM_MAX = 3;
export const CAM_ZOOM_DEFAULT = 2;

export const TEAM_PLAYER = 0;
export const TEAM_AI = 1;

export const POP_CAP = 24;
export const START_GOLD = 300;

export type UnitKind = 'worker' | 'soldier';

export interface UnitStats {
  hp: number;
  speed: number;
  cost: number;
  buildTime: number;
  sight: number;
  carry?: number;
  gatherRate?: number;
  range?: number;
  damage?: number;
  attackCd?: number;
}

export const UNIT_STATS: Record<UnitKind, UnitStats> = {
  worker: {
    hp: 45,
    speed: 54,
    cost: 50,
    buildTime: 6,
    sight: 190,
    carry: 30,
    gatherRate: 20,
  },
  soldier: {
    hp: 95,
    speed: 70,
    cost: 75,
    buildTime: 9,
    sight: 220,
    range: 28,
    damage: 9,
    attackCd: 800,
  },
};

/** 瓦片索引，与 art/tileset.ts 保持一致 */
export const T_GRASS = 0;
export const T_GRASS2 = 1;
export const T_DIRT = 2;
export const T_SAND = 3;
export const T_WATER = 4;
export const T_ROCK = 5;
export const T_ORE = 6;
export const T_FLOOR = 7;

/** 阻挡移动的瓦片 */
export const BLOCKING_TILES = new Set([T_WATER, T_ROCK]);
