import { POP_CAP, TEAM_PLAYER, TILE, UNIT_STATS } from '../config';
import { Mine } from '../world/map';
import type { World } from './World';
import type { Unit } from './Unit';

/**
 * 电脑对手：自己采矿、造兵、攒够一波就推过来。
 * 决策频率是 1 秒一次，避免每帧都重新评估。
 */
export class AiController {
  private readonly world: World;
  private timer = 0;
  private attacking = false;
  private workersWanted = 2;
  /** 开局过了多久（秒） */
  private elapsed = 0;
  /** 开战前先给玩家一段安心攒经济的时间 */
  private readonly peaceTime = 150;
  /** 一波进攻派出几个兵 */
  private readonly waveSize = 2;
  /** 家里最多养几个兵，多了留着当守军 */
  private readonly armyCap = 3;

  constructor(world: World) {
    this.world = world;
  }

  update(dt: number): void {
    this.elapsed += dt;

    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 1;

    const team = this.world.teams[1];
    const base = this.world.baseOf(1);
    if (!base || this.world.finished) return;

    const workers = team.units.filter((u) => u.kind === 'worker');
    const soldiers = team.units.filter((u) => u.kind === 'soldier');

    // --- 造兵：限流 + 按缺口排序，避免队列无限堆积 ---
    const pendingWorkers = base.queue.filter((k) => k === 'worker').length;
    const pendingSoldiers = base.queue.length - pendingWorkers;

    if (team.pop < POP_CAP && base.pendingCount < 3) {
      if (workers.length + pendingWorkers < this.workersWanted) {
        if (team.gold >= UNIT_STATS.worker.cost) base.queue.push('worker');
      } else if (soldiers.length + pendingSoldiers < this.armyCap) {
        if (team.gold >= UNIT_STATS.soldier.cost) base.queue.push('soldier');
      }
    }

    // --- 派工人采矿 ---
    const assigned = new Map<number, number>();
    for (const worker of workers) {
      if (worker.mine) {
        assigned.set(worker.mine.id, (assigned.get(worker.mine.id) ?? 0) + 1);
      }
    }

    for (const worker of workers) {
      if (worker.state !== 'idle' || worker.mine) continue;

      const mine = this.pickMine(worker, assigned);
      if (mine) {
        assigned.set(mine.id, (assigned.get(mine.id) ?? 0) + 1);
        worker.orderGather(mine);
      }
    }

    // --- 防守：敌人靠近基地就全员回防 ---
    const threat = this.nearestEnemyTo(base.x, base.y, 260);
    const idleSoldiers = soldiers.filter((s) => s.state === 'idle' && !s.target);

    if (threat) {
      this.attacking = false;
      for (const soldier of idleSoldiers) {
        soldier.orderAttack(threat);
      }
      return;
    }

    // --- 进攻：熬过开局长达，才派一波兵过来 ---
    if (
      !this.attacking &&
      soldiers.length >= this.waveSize &&
      this.elapsed >= this.peaceTime
    ) {
      this.attacking = true;
      const playerBase = this.world.baseOf(TEAM_PLAYER);
      if (playerBase) {
        base.rally = { x: playerBase.x, y: playerBase.y };
        // 只派出一部分，家里留着守军
        for (const soldier of soldiers.slice(0, this.waveSize)) {
          soldier.orderMove(playerBase.x, playerBase.y);
        }
      }
    }

    // 部队打光了，重置进攻状态
    if (this.attacking && soldiers.length === 0) {
      this.attacking = false;
      this.workersWanted = Math.min(7, this.workersWanted + 1);
    }
  }

  private pickMine(worker: Unit, assigned: Map<number, number>): Mine | null {
    let best: Mine | null = null;
    let bestDist = Infinity;

    for (const mine of this.world.map.mines) {
      if (mine.amount <= 0) continue;
      if ((assigned.get(mine.id) ?? 0) >= 2) continue;

      const dist = Math.hypot(mine.x - worker.x, mine.y - worker.y);
      if (dist < bestDist) {
        bestDist = dist;
        best = mine;
      }
    }

    return best;
  }

  private nearestEnemyTo(x: number, y: number, radius: number) {
    let best: Unit | null = null;
    let bestDist = radius;

    for (const enemy of this.world.unitsOf(TEAM_PLAYER)) {
      const dist = Math.hypot(enemy.x - x, enemy.y - y);
      if (dist < bestDist) {
        bestDist = dist;
        best = enemy;
      }
    }

    return best;
  }
}
