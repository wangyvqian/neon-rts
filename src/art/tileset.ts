import { makeCanvas, mulberry32 } from './pixel';
import { TILE } from '../config';

/**
 * 程序化地形瓦片集：8 种地形，每种 16x16，横向排成一张图。
 * 索引顺序必须和 config.ts 里的常量对应。
 */

const GRASS = ['#2f6134', '#2a5930', '#376d3c', '#3d7a42'];
const DIRT = ['#6b4a2a', '#5f4125', '#79552f', '#826038'];
const SAND = ['#c4a46a', '#b6975f', '#d0b078', '#c9ad76'];
const WATER = ['#24507a', '#1e4468', '#2c5c88', '#37709d'];
const ROCK = ['#4a4a55', '#3e3e48', '#565663', '#60606e'];
const ORE = ['#6b4a2a', '#5f4125'];
const FLOOR = ['#3a3f52', '#333849', '#434960', '#2d3243'];

type Painter = (
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  rng: () => number,
) => void;

function fillNoise(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  colors: string[],
  rng: () => number,
  density = 0.55,
): void {
  for (let y = 0; y < TILE; y += 1) {
    for (let x = 0; x < TILE; x += 1) {
      if (rng() > density) continue;
      ctx.fillStyle = colors[Math.floor(rng() * colors.length) % colors.length];
      ctx.fillRect(ox + x, oy + y, 1, 1);
    }
  }
}

const PAINTERS: Painter[] = [
  // 0 草地
  (ctx, ox, oy, rng) => {
    ctx.fillStyle = GRASS[0];
    ctx.fillRect(ox, oy, TILE, TILE);
    fillNoise(ctx, ox, oy, GRASS, rng, 0.6);
    ctx.fillStyle = GRASS[3];
    for (let i = 0; i < 3; i += 1) {
      const x = Math.floor(rng() * TILE);
      const y = Math.floor(rng() * TILE);
      ctx.fillRect(ox + x, oy + y, 1, 2);
    }
  },
  // 1 草地变体
  (ctx, ox, oy, rng) => {
    ctx.fillStyle = GRASS[1];
    ctx.fillRect(ox, oy, TILE, TILE);
    fillNoise(ctx, ox, oy, GRASS, rng, 0.5);
    ctx.fillStyle = GRASS[2];
    for (let i = 0; i < 5; i += 1) {
      const x = Math.floor(rng() * TILE);
      const y = Math.floor(rng() * TILE);
      ctx.fillRect(ox + x, oy + y, 2, 1);
    }
  },
  // 2 泥土
  (ctx, ox, oy, rng) => {
    ctx.fillStyle = DIRT[0];
    ctx.fillRect(ox, oy, TILE, TILE);
    fillNoise(ctx, ox, oy, DIRT, rng, 0.65);
  },
  // 3 沙地
  (ctx, ox, oy, rng) => {
    ctx.fillStyle = SAND[0];
    ctx.fillRect(ox, oy, TILE, TILE);
    fillNoise(ctx, ox, oy, SAND, rng, 0.5);
  },
  // 4 水面（阻挡）
  (ctx, ox, oy, rng) => {
    ctx.fillStyle = WATER[0];
    ctx.fillRect(ox, oy, TILE, TILE);
    fillNoise(ctx, ox, oy, WATER, rng, 0.35);
    ctx.fillStyle = WATER[3];
    for (let i = 0; i < 2; i += 1) {
      const y = 2 + Math.floor(rng() * (TILE - 4));
      ctx.fillRect(ox + 2, oy + y, 6, 1);
    }
  },
  // 5 岩石（阻挡）
  (ctx, ox, oy, rng) => {
    ctx.fillStyle = ROCK[0];
    ctx.fillRect(ox, oy, TILE, TILE);
    fillNoise(ctx, ox, oy, ROCK, rng, 0.7);
    ctx.fillStyle = ROCK[3];
    ctx.fillRect(ox + 3, oy + 5, 5, 1);
    ctx.fillRect(ox + 9, oy + 11, 4, 1);
  },
  // 6 金矿
  (ctx, ox, oy, rng) => {
    ctx.fillStyle = ORE[0];
    ctx.fillRect(ox, oy, TILE, TILE);
    fillNoise(ctx, ox, oy, ORE, rng, 0.5);
    ctx.fillStyle = '#f2c14e';
    const spots = 3 + Math.floor(rng() * 3);
    for (let i = 0; i < spots; i += 1) {
      const x = 2 + Math.floor(rng() * (TILE - 5));
      const y = 2 + Math.floor(rng() * (TILE - 5));
      ctx.fillRect(ox + x, oy + y, 2, 2);
    }
  },
  // 7 基地地板
  (ctx, ox, oy, rng) => {
    ctx.fillStyle = FLOOR[0];
    ctx.fillRect(ox, oy, TILE, TILE);
    fillNoise(ctx, ox, oy, FLOOR, rng, 0.3);
    ctx.fillStyle = FLOOR[3];
    ctx.fillRect(ox, oy, TILE, 1);
    ctx.fillRect(ox, oy, 1, TILE);
  },
];

export function buildTileset(): HTMLCanvasElement {
  const count = PAINTERS.length;
  const canvas = makeCanvas(TILE * count, TILE);
  const ctx = canvas.getContext('2d');

  if (!ctx) return canvas;

  PAINTERS.forEach((paint, index) => {
    paint(ctx, index * TILE, 0, mulberry32(1000 + index * 77));
  });

  return canvas;
}
