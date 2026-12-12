import Phaser from 'phaser';
import { MAP_H, MAP_W, POP_CAP, START_GOLD, TILE, TEAM_PLAYER, UnitKind } from '../config';
import { GameMap, isWalkable, Mine } from '../world/map';
import { Unit } from './Unit';
import { Building } from './Building';
import { AiController } from './Ai';
import type { Damageable } from './target';

export interface TeamState {
  gold: number;
  pop: number;
  popCap: number;
  units: Unit[];
  buildings: Building[];
}

export interface SelectionRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** 模拟层：持有地图、单位、建筑、金矿，并把每帧的逻辑串起来。 */
export class World {
  readonly scene: Phaser.Scene;
  readonly map: GameMap;

  units: Unit[] = [];
  buildings: Building[] = [];
  teams: TeamState[] = [];
  selected: Unit[] = [];

  readonly ai: AiController;

  finished = false;
  winner = -1;
  onGameOver: ((winner: number) => void) | null = null;

  private mineSprites = new Map<number, Phaser.GameObjects.Image>();

  constructor(scene: Phaser.Scene, map: GameMap) {
    this.scene = scene;
    this.map = map;

    for (let team = 0; team < 2; team += 1) {
      this.teams.push({
        gold: START_GOLD,
        pop: 0,
        popCap: POP_CAP,
        units: [],
        buildings: [],
      });
    }

    for (const mine of map.mines) {
      const sprite = scene.add.image(mine.x, mine.y, 'mine').setOrigin(0.5, 0.5);
      this.mineSprites.set(mine.id, sprite);
    }

    this.addBuilding(TEAM_PLAYER, map.playerBase.tx, map.playerBase.ty);
    this.addBuilding(1, map.aiBase.tx, map.aiBase.ty);

    this.ai = new AiController(this);
  }

  // ---------- 实体创建 ----------

  addUnit(kind: UnitKind, team: number, x: number, y: number): Unit {
    const unit = new Unit(this.scene, this, kind, team, x, y);
    this.units.push(unit);
    this.teams[team].units.push(unit);
    this.teams[team].pop += 1;

    // 玩家的工人建好后自动去最近的矿，省得新手对着空地发呆
    if (kind === 'worker' && team === TEAM_PLAYER) {
      const mine = this.nearestMine(x, y);
      if (mine) unit.orderGather(mine);
    }

    return unit;
  }

  /** 找最近的、还没被占满的矿 */
  nearestMine(x: number, y: number): Mine | null {
    const counts = new Map<number, number>();

    for (const unit of this.units) {
      if (unit.mine) {
        counts.set(unit.mine.id, (counts.get(unit.mine.id) ?? 0) + 1);
      }
    }

    let best: Mine | null = null;
    let bestDist = Infinity;

    for (const mine of this.map.mines) {
      if (mine.amount <= 0) continue;
      if ((counts.get(mine.id) ?? 0) >= 3) continue;

      const dist = Math.hypot(mine.x - x, mine.y - y);
      if (dist < bestDist) {
        bestDist = dist;
        best = mine;
      }
    }

    return best;
  }

  addBuilding(team: number, tx: number, ty: number): Building {
    const building = new Building(this.scene, this, team, tx, ty);
    this.buildings.push(building);
    this.teams[team].buildings.push(building);
    return building;
  }

  // ---------- 查询 ----------

  baseOf(team: number): Building | undefined {
    return this.teams[team].buildings[0];
  }

  enemiesOf(team: number): Damageable[] {
    const other = team === TEAM_PLAYER ? 1 : 0;
    const list: Damageable[] = [];
    for (const unit of this.teams[other].units) list.push(unit);
    for (const building of this.teams[other].buildings) list.push(building);
    return list;
  }

  unitsOf(team: number): Unit[] {
    return this.teams[team].units;
  }

  findSpawnTile(tx: number, ty: number): { x: number; y: number } {
    for (let r = 3; r < 12; r += 1) {
      for (let dy = -r; dy <= r; dy += 1) {
        for (let dx = -r; dx <= r; dx += 1) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const x = tx + dx;
          const y = ty + dy;
          if (!isWalkable(this.map, x, y)) continue;
          return { x: x * TILE + TILE / 2, y: y * TILE + TILE / 2 };
        }
      }
    }
    return { x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 };
  }

  // ---------- 经济 ----------

  depositGold(team: number, amount: number): void {
    if (amount <= 0) return;
    this.teams[team].gold += amount;

    const base = this.baseOf(team);
    if (!base) return;

    const label = this.scene.add
      .text(base.x, base.y - 28, `+${Math.round(amount)}`, {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: '#f2c14e',
      })
      .setOrigin(0.5)
      .setDepth(40);

    this.scene.tweens.add({
      targets: label,
      y: base.y - 44,
      alpha: 0,
      duration: 700,
      onComplete: () => label.destroy(),
    });
  }

  onWorkerLoaded(unit: Unit): void {
    const base = this.baseOf(unit.team);
    if (!base) return;
    unit.setPath(base.tx, base.ty);
  }

  // ---------- 战斗 ----------

  onAttack(attacker: Unit, target: Damageable): void {
    const spark = this.scene.add
      .rectangle(target.x, target.y, 3, 3, 0xffe9a8)
      .setDepth(20);

    this.scene.tweens.add({
      targets: spark,
      x: target.x + (Math.random() - 0.5) * 10,
      y: target.y + (Math.random() - 0.5) * 10,
      alpha: 0,
      duration: 180,
      onComplete: () => spark.destroy(),
    });
  }

  onUnitDied(unit: Unit): void {
    const puff = this.scene.add
      .image(unit.x, unit.y, 'dot')
      .setDepth(18)
      .setScale(1.4)
      .setTint(unit.team === TEAM_PLAYER ? 0x3fa9f5 : 0xf2544b);

    this.scene.tweens.add({
      targets: puff,
      scale: 0,
      alpha: 0,
      duration: 260,
      onComplete: () => puff.destroy(),
    });

    this.scene.tweens.add({
      targets: unit.sprite,
      alpha: 0,
      scale: 0.4,
      duration: 220,
      onComplete: () => unit.sprite.destroy(),
    });

    this.scene.tweens.add({
      targets: [unit.hpBarBg, unit.hpBar],
      alpha: 0,
      duration: 200,
      onComplete: () => {
        unit.hpBarBg.destroy();
        unit.hpBar.destroy();
      },
    });

    const team = this.teams[unit.team];
    team.units = team.units.filter((u) => u !== unit);
    team.pop = Math.max(0, team.pop - 1);

    this.selected = this.selected.filter((u) => u !== unit);
  }

  onBuildingDied(building: Building): void {
    this.scene.tweens.add({
      targets: building.sprite,
      alpha: 0,
      scale: 1.4,
      duration: 400,
      onComplete: () => building.sprite.destroy(),
    });

    this.finished = true;
    this.winner = building.team === TEAM_PLAYER ? 1 : 0;
    this.onGameOver?.(this.winner);
  }

  // ---------- 选择 ----------

  setSelection(units: Unit[]): void {
    this.selected = units;
  }

  clearSelection(): void {
    this.selected = [];
  }

  selectInRect(rect: SelectionRect): Unit[] {
    const minX = Math.min(rect.x0, rect.x1);
    const maxX = Math.max(rect.x0, rect.x1);
    const minY = Math.min(rect.y0, rect.y1);
    const maxY = Math.max(rect.y0, rect.y1);

    const picked: Unit[] = [];

    for (const unit of this.unitsOf(TEAM_PLAYER)) {
      if (unit.dead) continue;
      if (unit.x >= minX && unit.x <= maxX && unit.y >= minY && unit.y <= maxY) {
        picked.push(unit);
      }
    }

    return picked;
  }

  unitAt(x: number, y: number): Unit | null {
    let best: Unit | null = null;
    let bestDist = 14;

    for (const unit of this.units) {
      if (unit.dead) continue;
      const dist = Math.hypot(unit.x - x, unit.y - y);
      if (dist < bestDist) {
        bestDist = dist;
        best = unit;
      }
    }

    return best;
  }

  // ---------- 主循环 ----------

  update(dt: number): void {
    for (const building of this.buildings) building.update(dt);
    for (const unit of this.units) unit.update(dt);

    this.separate(dt);
    this.updateMines();
    this.reassignIdleWorkers();
    this.ai.update(dt);

    this.units = this.units.filter((u) => !u.dead);
  }

  /** 闲下来的工人自动回矿上干活，经济不会断链 */
  private reassignIdleWorkers(): void {
    for (const worker of this.teams[TEAM_PLAYER].units) {
      if (worker.kind !== 'worker') continue;
      if (worker.dead || worker.state !== 'idle') continue;
      if (worker.mine || worker.order !== 'none') continue;

      const mine = this.nearestMine(worker.x, worker.y);
      if (mine) worker.orderGather(mine);
    }
  }

  /** 简单的分离，避免单位叠在一起 */
  private separate(dt: number): void {
    const units = this.units;
    const min = 12;
    // 分离力必须远小于移动速度，否则几个单位挤在一起时
    // 会互相推得走不动（工人会卡在矿前，采不到矿）
    const maxPush = 30 * dt;

    for (let i = 0; i < units.length; i += 1) {
      for (let j = i + 1; j < units.length; j += 1) {
        const a = units[i];
        const b = units[j];
        if (a.dead || b.dead) continue;

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const distSq = dx * dx + dy * dy;

        if (distSq > min * min) continue;

        const dist = Math.sqrt(distSq) || 0.01;
        const push = Math.min((min - dist) / 2, maxPush);
        const nx = dx / dist;
        const ny = dy / dist;

        const ax = a.x;
        const ay = a.y;
        const bx = b.x;
        const by = b.y;

        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;

        // 别把单位挤进水里或石头里，否则它会卡在原地
        if (!isWalkable(this.map, Math.floor(a.x / TILE), Math.floor(a.y / TILE))) {
          a.x = ax;
          a.y = ay;
        }
        if (!isWalkable(this.map, Math.floor(b.x / TILE), Math.floor(b.y / TILE))) {
          b.x = bx;
          b.y = by;
        }
      }
    }

    for (const unit of units) {
      unit.x = Phaser.Math.Clamp(unit.x, TILE / 2, MAP_W * TILE - TILE / 2);
      unit.y = Phaser.Math.Clamp(unit.y, TILE / 2, MAP_H * TILE - TILE / 2);
    }
  }

  private updateMines(): void {
    for (const mine of this.map.mines) {
      const sprite = this.mineSprites.get(mine.id);
      if (!sprite) continue;

      const ratio = Math.max(0, mine.amount / mine.max);
      sprite.setVisible(ratio > 0);
      sprite.setScale(0.7 + ratio * 0.3);
      sprite.setAlpha(0.55 + ratio * 0.45);
    }
  }
}
