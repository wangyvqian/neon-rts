import {
  BLOCKING_TILES,
  MAP_H,
  MAP_W,
  T_DIRT,
  T_FLOOR,
  T_GRASS,
  T_GRASS2,
  T_ORE,
  T_ROCK,
  T_SAND,
  T_WATER,
  TILE,
} from '../config';
import { mulberry32 } from '../art/pixel';

export interface Mine {
  id: number;
  tx: number;
  ty: number;
  x: number;
  y: number;
  amount: number;
  max: number;
}

export interface BaseSpot {
  tx: number;
  ty: number;
  x: number;
  y: number;
}

export interface GameMap {
  tiles: number[][];
  walkable: Uint8Array;
  mines: Mine[];
  playerBase: BaseSpot;
  aiBase: BaseSpot;
  seed: number;
}

export function tileIndex(tx: number, ty: number): number {
  return ty * MAP_W + tx;
}

export function isWalkable(map: GameMap, tx: number, ty: number): boolean {
  if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return false;
  return map.walkable[tileIndex(tx, ty)] === 1;
}

/** 把一行直线上的阻挡物清掉，形成走廊 */
function carve(map: GameMap, x0: number, y0: number, x1: number, y1: number, width = 2): void {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  const half = Math.floor(width / 2);

  for (let i = 0; i <= steps; i += 1) {
    const t = steps === 0 ? 0 : i / steps;
    const cx = Math.round(x0 + (x1 - x0) * t);
    const cy = Math.round(y0 + (y1 - y0) * t);

    for (let dy = -half; dy <= half; dy += 1) {
      for (let dx = -half; dx <= half; dx += 1) {
        const tx = cx + dx;
        const ty = cy + dy;
        if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) continue;
        const idx = tileIndex(tx, ty);
        map.walkable[idx] = 1;
        if (map.tiles[ty][tx] !== T_FLOOR) map.tiles[ty][tx] = T_DIRT;
      }
    }
  }
}

/** 从起点做一次洪水填充，统计能走到的格子 */
function reachable(map: GameMap, sx: number, sy: number): Uint8Array {
  const seen = new Uint8Array(MAP_W * MAP_H);
  if (!isWalkable(map, sx, sy)) return seen;

  const queue: number[] = [tileIndex(sx, sy)];
  seen[queue[0]] = 1;

  while (queue.length > 0) {
    const idx = queue.pop() as number;
    const tx = idx % MAP_W;
    const ty = Math.floor(idx / MAP_W);

    const neighbours = [
      [tx + 1, ty],
      [tx - 1, ty],
      [tx, ty + 1],
      [tx, ty - 1],
    ];

    for (const [nx, ny] of neighbours) {
      if (!isWalkable(map, nx, ny)) continue;
      const nIdx = tileIndex(nx, ny);
      if (seen[nIdx]) continue;
      seen[nIdx] = 1;
      queue.push(nIdx);
    }
  }

  return seen;
}

/** 在半径范围内找一个可用的空地 */
function findFreeSpot(
  map: GameMap,
  rng: () => number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  avoid: BaseSpot[],
  minBaseDist: number,
): { tx: number; ty: number } | null {
  for (let attempt = 0; attempt < 600; attempt += 1) {
    const tx = minX + Math.floor(rng() * (maxX - minX));
    const ty = minY + Math.floor(rng() * (maxY - minY));

    if (!isWalkable(map, tx, ty)) continue;

    let ok = true;
    for (const base of avoid) {
      if (Math.abs(base.tx - tx) + Math.abs(base.ty - ty) < minBaseDist) {
        ok = false;
        break;
      }
    }
    if (!ok) continue;

    // 附近不能已经有矿
    let clash = false;
    for (const mine of map.mines) {
      if (Math.abs(mine.tx - tx) + Math.abs(mine.ty - ty) < 12) {
        clash = true;
        break;
      }
    }
    if (clash) continue;

    return { tx, ty };
  }

  return null;
}

export function generateMap(seed = 20261212): GameMap {
  const rng = mulberry32(seed);
  const tiles: number[][] = [];

  for (let y = 0; y < MAP_H; y += 1) {
    const row: number[] = [];
    for (let x = 0; x < MAP_W; x += 1) {
      row.push(rng() > 0.72 ? T_GRASS2 : T_GRASS);
    }
    tiles.push(row);
  }

  const map: GameMap = {
    tiles,
    walkable: new Uint8Array(MAP_W * MAP_H).fill(1),
    mines: [],
    playerBase: { tx: 12, ty: MAP_H / 2, x: 0, y: 0 },
    aiBase: { tx: MAP_W - 16, ty: MAP_H / 2, x: 0, y: 0 },
    seed,
  };

  // --- 水塘 ---
  for (let i = 0; i < 5; i += 1) {
    const cx = 10 + Math.floor(rng() * (MAP_W - 20));
    const cy = 6 + Math.floor(rng() * (MAP_H - 12));
    const rx = 3 + Math.floor(rng() * 5);
    const ry = 2 + Math.floor(rng() * 4);

    for (let y = cy - ry; y <= cy + ry; y += 1) {
      for (let x = cx - rx; x <= cx + rx; x += 1) {
        if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) continue;
        const dx = (x - cx) / rx;
        const dy = (y - cy) / ry;
        if (dx * dx + dy * dy > 1) continue;
        tiles[y][x] = T_WATER;
        map.walkable[tileIndex(x, y)] = 0;
      }
    }
  }

  // --- 岩石 ---
  for (let i = 0; i < 14; i += 1) {
    const cx = 6 + Math.floor(rng() * (MAP_W - 12));
    const cy = 4 + Math.floor(rng() * (MAP_H - 8));
    const r = 1 + Math.floor(rng() * 3);

    for (let y = cy - r; y <= cy + r; y += 1) {
      for (let x = cx - r; x <= cx + r; x += 1) {
        if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) continue;
        if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) continue;
        tiles[y][x] = T_ROCK;
        map.walkable[tileIndex(x, y)] = 0;
      }
    }
  }

  // --- 沙滩：水边一圈沙地 ---
  for (let y = 1; y < MAP_H - 1; y += 1) {
    for (let x = 1; x < MAP_W - 1; x += 1) {
      if (tiles[y][x] !== T_WATER) continue;
      const near = [
        tiles[y - 1][x],
        tiles[y + 1][x],
        tiles[y][x - 1],
        tiles[y][x + 1],
      ];
      if (near.some((t) => t === T_WATER)) continue;
      for (const [nx, ny] of [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ]) {
        if (tiles[ny][nx] === T_WATER || tiles[ny][nx] === T_ROCK) continue;
        tiles[ny][nx] = T_SAND;
      }
    }
  }

  // --- 基地地面 ---
  for (const base of [map.playerBase, map.aiBase]) {
    for (let y = base.ty - 2; y <= base.ty + 2; y += 1) {
      for (let x = base.tx - 2; x <= base.tx + 2; x += 1) {
        if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) continue;
        tiles[y][x] = T_FLOOR;
        map.walkable[tileIndex(x, y)] = 1;
      }
    }
    base.x = base.tx * TILE + TILE / 2;
    base.y = base.ty * TILE + TILE / 2;
  }

  // --- 金矿 ---
  const mineSpots: BaseSpot[] = [];
  for (let i = 0; i < 9; i += 1) {
    const spot = findFreeSpot(
      map,
      rng,
      8,
      MAP_W - 8,
      6,
      MAP_H - 6,
      [map.playerBase, map.aiBase],
      14,
    );

    if (!spot) continue;

    // 2x2 的矿脉
    for (let y = spot.ty; y <= spot.ty + 1; y += 1) {
      for (let x = spot.tx; x <= spot.tx + 1; x += 1) {
        if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) continue;
        tiles[y][x] = T_ORE;
        map.walkable[tileIndex(x, y)] = 1;
      }
    }

    const mine: Mine = {
      id: map.mines.length,
      tx: spot.tx,
      ty: spot.ty,
      x: spot.tx * TILE + TILE,
      y: spot.ty * TILE + TILE,
      amount: 1200,
      max: 1200,
    };
    map.mines.push(mine);
    mineSpots.push({ tx: spot.tx, ty: spot.ty, x: mine.x, y: mine.y });
  }

  // --- 连通性兜底：把够不到的地方凿通 ---
  for (let pass = 0; pass < 3; pass += 1) {
    const seen = reachable(map, map.playerBase.tx, map.playerBase.ty);

    const targets: BaseSpot[] = [map.aiBase, ...mineSpots];
    let fixed = false;

    for (const target of targets) {
      if (seen[tileIndex(target.tx, target.ty)]) continue;
      carve(map, map.playerBase.tx, map.playerBase.ty, target.tx, target.ty, 2);
      fixed = true;
    }

    if (!fixed) break;
  }

  return map;
}
