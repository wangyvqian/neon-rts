import {
  T_DIRT,
  T_FLOOR,
  T_GRASS,
  T_GRASS2,
  T_ORE,
  T_ROCK,
  T_SAND,
  T_WATER,
} from '../config';
import { makeCanvas } from '../art/pixel';
import { GameMap } from './map';

const COLORS: Record<number, string> = {
  [T_GRASS]: '#2f6134',
  [T_GRASS2]: '#356b3a',
  [T_DIRT]: '#6b4a2a',
  [T_SAND]: '#c4a46a',
  [T_WATER]: '#24507a',
  [T_ROCK]: '#4a4a55',
  [T_ORE]: '#f2c14e',
  [T_FLOOR]: '#3a3f52',
};

/** 小地图：每格一个像素，直接从地形数据生成 */
export function buildMinimap(map: GameMap): HTMLCanvasElement {
  const canvas = makeCanvas(map.tiles[0].length, map.tiles.length);
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  map.tiles.forEach((row, y) => {
    row.forEach((tile, x) => {
      ctx.fillStyle = COLORS[tile] ?? '#222222';
      ctx.fillRect(x, y, 1, 1);
    });
  });

  return canvas;
}
