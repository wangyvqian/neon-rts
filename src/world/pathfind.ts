import { MAP_H, MAP_W } from '../config';

export interface TilePoint {
  x: number;
  y: number;
}

interface HeapItem {
  index: number;
  f: number;
}

/** 极简二叉堆，A* 用 */
class MinHeap {
  private items: HeapItem[] = [];

  get size(): number {
    return this.items.length;
  }

  push(item: HeapItem): void {
    this.items.push(item);
    let i = this.items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.items[parent].f <= this.items[i].f) break;
      [this.items[parent], this.items[i]] = [this.items[i], this.items[parent]];
      i = parent;
    }
  }

  pop(): HeapItem | undefined {
    if (this.items.length === 0) return undefined;
    const top = this.items[0];
    const last = this.items.pop() as HeapItem;

    if (this.items.length > 0) {
      this.items[0] = last;
      let i = 0;
      for (;;) {
        const left = i * 2 + 1;
        const right = left + 1;
        let smallest = i;
        if (left < this.items.length && this.items[left].f < this.items[smallest].f) smallest = left;
        if (right < this.items.length && this.items[right].f < this.items[smallest].f) smallest = right;
        if (smallest === i) break;
        [this.items[smallest], this.items[i]] = [this.items[i], this.items[smallest]];
        i = smallest;
      }
    }

    return top;
  }
}

const DIRS: Array<[number, number, number]> = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

function heuristic(ax: number, ay: number, bx: number, by: number): number {
  const dx = Math.abs(ax - bx);
  const dy = Math.abs(ay - by);
  return (dx + dy) + (Math.SQRT2 - 2) * Math.min(dx, dy);
}

/**
 * 八方向 A*，不允许斜穿障碍（斜向移动要求两个正交邻格都可走）。
 * 返回从起点到终点的瓦片序列（不含起点）。
 */
export function findPath(
  walkable: Uint8Array,
  sx: number,
  sy: number,
  tx: number,
  ty: number,
): TilePoint[] | null {
  const start = sy * MAP_W + sx;
  const goal = ty * MAP_W + tx;

  if (start === goal) return [];
  if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return null;
  if (walkable[goal] === 0) {
    // 目标是障碍时，找它周围最近的可走格
    let best: TilePoint | null = null;
    let bestDist = Infinity;
    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        const nx = tx + dx;
        const ny = ty + dy;
        if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
        if (walkable[ny * MAP_W + nx] === 0) continue;
        const d = heuristic(nx, ny, sx, sy);
        if (d < bestDist) {
          bestDist = d;
          best = { x: nx, y: ny };
        }
      }
    }
    if (!best) return null;
    return findPath(walkable, sx, sy, best.x, best.y);
  }

  const gScore = new Float32Array(MAP_W * MAP_H).fill(Infinity);
  const cameFrom = new Int32Array(MAP_W * MAP_H).fill(-1);
  const closed = new Uint8Array(MAP_W * MAP_H);
  const open = new MinHeap();

  gScore[start] = 0;
  open.push({ index: start, f: heuristic(sx, sy, tx, ty) });

  while (open.size > 0) {
    const current = open.pop();
    if (!current) break;

    if (current.index === goal) {
      const path: TilePoint[] = [];
      let idx = goal;
      while (idx !== start && idx !== -1) {
        path.push({ x: idx % MAP_W, y: Math.floor(idx / MAP_W) });
        idx = cameFrom[idx];
      }
      path.reverse();
      return path;
    }

    if (closed[current.index]) continue;
    closed[current.index] = 1;

    const cx = current.index % MAP_W;
    const cy = Math.floor(current.index / MAP_W);

    for (const [dx, dy, cost] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;

      const nIdx = ny * MAP_W + nx;
      if (walkable[nIdx] === 0 || closed[nIdx]) continue;

      // 斜向不能切角
      if (dx !== 0 && dy !== 0) {
        if (walkable[cy * MAP_W + nx] === 0) continue;
        if (walkable[ny * MAP_W + cx] === 0) continue;
      }

      const tentative = gScore[current.index] + cost;
      if (tentative < gScore[nIdx]) {
        gScore[nIdx] = tentative;
        cameFrom[nIdx] = current.index;
        open.push({ index: nIdx, f: tentative + heuristic(nx, ny, tx, ty) });
      }
    }
  }

  return null;
}
