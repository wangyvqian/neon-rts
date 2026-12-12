import Phaser from 'phaser';
import { TEAM_PLAYER, TILE, UNIT_STATS, UnitKind } from '../config';
import { PALETTE } from '../art/palette';
import { findPath, TilePoint } from '../world/pathfind';
import { Mine } from '../world/map';
import type { World } from './World';
import type { Damageable } from './target';

export type UnitState = 'idle' | 'move' | 'gather' | 'return' | 'attack';

export class Unit implements Damageable {
  readonly scene: Phaser.Scene;
  readonly world: World;
  readonly kind: UnitKind;
  readonly team: number;

  x: number;
  y: number;
  hp: number;
  readonly maxHp: number;
  readonly speed: number;

  sprite: Phaser.GameObjects.Sprite;
  hpBarBg: Phaser.GameObjects.Rectangle;
  hpBar: Phaser.GameObjects.Rectangle;

  state: UnitState = 'idle';
  path: TilePoint[] = [];
  private pathIndex = 0;
  private repathCooldown = 0;

  target: Damageable | null = null;
  mine: Mine | null = null;
  carry = 0;
  private attackCooldown = 0;

  dead = false;
  /** 玩家下达的指令，用于区分「玩家命令」和「自动行为」 */
  order: 'none' | 'move' | 'attack' | 'gather' = 'none';

  constructor(scene: Phaser.Scene, world: World, kind: UnitKind, team: number, x: number, y: number) {
    this.scene = scene;
    this.world = world;
    this.kind = kind;
    this.team = team;
    this.x = x;
    this.y = y;

    const stats = UNIT_STATS[kind];
    this.hp = stats.hp;
    this.maxHp = stats.hp;
    this.speed = stats.speed;

    const texture = kind === 'worker' ? 'worker' : 'soldier';
    this.sprite = scene.add.sprite(x, y, `${texture}${team}`).setOrigin(0.5, 0.82);

    this.hpBarBg = scene.add.rectangle(x, y - 11, 13, 2, 0x1a1d29).setOrigin(0.5);
    this.hpBar = scene.add.rectangle(x, y - 11, 13, 2, 0x4ade80).setOrigin(0, 0.5);
  }

  get tileX(): number {
    return Math.floor(this.x / TILE);
  }

  get tileY(): number {
    return Math.floor(this.y / TILE);
  }

  /** 选中框用 */
  get isPlayerUnit(): boolean {
    return this.team === TEAM_PLAYER;
  }

  setPath(tx: number, ty: number): boolean {
    const path = findPath(this.world.map.walkable, this.tileX, this.tileY, tx, ty);
    if (!path) {
      // 找不到路就把旧路径丢掉，否则单位会沿着过期路径原地发呆
      this.path = [];
      this.pathIndex = 0;
      return false;
    }
    this.path = path;
    this.pathIndex = 0;
    return true;
  }

  orderMove(x: number, y: number): void {
    this.target = null;
    this.mine = null;
    this.order = 'move';
    const tx = Math.floor(x / TILE);
    const ty = Math.floor(y / TILE);
    if (this.setPath(tx, ty)) {
      this.state = 'move';
    } else {
      this.state = 'idle';
    }
  }

  orderAttack(target: Damageable): void {
    this.mine = null;
    this.target = target;
    this.order = 'attack';
    this.state = 'attack';
    this.repathCooldown = 0;
  }

  orderGather(mine: Mine): void {
    this.target = null;
    this.mine = mine;
    this.order = 'gather';
    this.state = 'gather';
    if (!this.setPath(mine.tx, mine.ty)) {
      this.state = 'idle';
      this.mine = null;
    }
  }

  takeDamage(amount: number): void {
    if (this.dead) return;
    this.hp -= amount;
    this.sprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    this.scene.time.delayedCall(60, () => {
      if (!this.dead) {
        this.sprite.setTint(0xffffff).setTintMode(Phaser.TintModes.MULTIPLY);
      }
    });
    if (this.hp <= 0) {
      this.hp = 0;
      this.dead = true;
      this.world.onUnitDied(this);
    }
  }

  update(dt: number): void {
    if (this.dead) return;

    this.repathCooldown = Math.max(0, this.repathCooldown - dt);
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);

    switch (this.state) {
      case 'move':
        this.tickMove(dt);
        break;
      case 'gather':
        this.tickGather(dt);
        break;
      case 'return':
        this.tickReturn(dt);
        break;
      case 'attack':
        this.tickAttack(dt);
        break;
      default:
        this.tickIdle(dt);
        break;
    }

    this.sync();
  }

  private sync(): void {
    this.sprite.setPosition(this.x, this.y);
    this.sprite.setFlipX(this.sprite.flipX);

    const ratio = Math.max(0, this.hp / this.maxHp);
    this.hpBarBg.setPosition(this.x, this.y - 11);
    this.hpBar.setPosition(this.x - 6.5, this.y - 11);
    this.hpBar.width = 13 * ratio;
    this.hpBar.setFillStyle(ratio > 0.35 ? 0x4ade80 : 0xf87171, 1);
  }

  /** 沿路径前进，返回 true 表示还在路上 */
  private followPath(dt: number): boolean {
    if (this.pathIndex >= this.path.length) return false;

    const waypoint = this.path[this.pathIndex];
    const tx = waypoint.x * TILE + TILE / 2;
    const ty = waypoint.y * TILE + TILE / 2;
    const dx = tx - this.x;
    const dy = ty - this.y;
    const dist = Math.hypot(dx, dy);

    if (dist < 2.5) {
      this.pathIndex += 1;
      return this.pathIndex < this.path.length;
    }

    const step = Math.min(this.speed * dt, dist);
    this.x += (dx / dist) * step;
    this.y += (dy / dist) * step;
    this.sprite.setFlipX(dx < 0);

    return true;
  }

  private tickMove(dt: number): void {
    if (!this.followPath(dt)) {
      this.path = [];
      this.state = 'idle';
      this.order = 'none';
    }
  }

  private tickGather(dt: number): void {
    const mine = this.mine;

    if (!mine || mine.amount <= 0) {
      this.mine = null;
      this.state = 'idle';
      this.order = 'none';
      return;
    }

    const dist = Math.hypot(mine.x - this.x, mine.y - this.y);

    if (dist > TILE * 1.8) {
      if (!this.followPath(dt) && this.repathCooldown <= 0) {
        this.repathCooldown = 0.6;

        if (!this.setPath(mine.tx, mine.ty)) {
          // 这块矿实在走不到，换一块
          const alt = this.world.nearestMine(this.x, this.y);
          if (alt && alt.id !== mine.id) this.orderGather(alt);
        }
      }
      return;
    }

    const stats = UNIT_STATS.worker;
    const take = Math.min(
      (stats.gatherRate ?? 0) * dt,
      mine.amount,
      (stats.carry ?? 0) - this.carry,
    );

    mine.amount -= take;
    this.carry += take;

    if (this.carry >= (stats.carry ?? 0) - 0.01 || mine.amount <= 0) {
      this.state = 'return';
      this.order = 'none';
      this.world.onWorkerLoaded(this);
    }
  }

  private tickReturn(dt: number): void {
    const base = this.world.baseOf(this.team);

    if (!base) {
      this.state = 'idle';
      return;
    }

    const dist = Math.hypot(base.x - this.x, base.y - this.y);

    if (dist > TILE * 2.2) {
      if (!this.followPath(dt) && this.repathCooldown <= 0) {
        this.repathCooldown = 0.6;
        this.setPath(base.tx, base.ty);
      }
      return;
    }

    this.world.depositGold(this.team, this.carry);
    this.carry = 0;
    this.mine = null;
    this.state = 'idle';
    this.order = 'none';
  }

  private tickAttack(dt: number): void {
    const target = this.target;

    if (!target || target.dead || target.hp <= 0) {
      this.target = null;
      this.state = 'idle';
      this.order = 'none';
      return;
    }

    const stats = UNIT_STATS.soldier;
    const range = stats.range ?? 24;

    // 目标是个建筑就老老实实打建筑（这是玩家下的命令，不该乱改）；
    // 目标是单位时才就近还手，不然会被敌人牵着走。
    let aim: Damageable = target;
    let dist = Math.hypot(target.x - this.x, target.y - this.y);

    if (target.kind !== 'base') {
      for (const enemy of this.world.enemiesOf(this.team)) {
        const d = Math.hypot(enemy.x - this.x, enemy.y - this.y);
        if (d < dist && d <= range + 10) {
          aim = enemy;
          dist = d;
        }
      }
    }

    if (dist > range) {
      if (!this.followPath(dt) && this.repathCooldown <= 0) {
        this.repathCooldown = 0.5;
        this.setPath(
          Math.floor(aim.x / TILE),
          Math.floor(aim.y / TILE),
        );
      }
      return;
    }

    this.sprite.setFlipX(aim.x < this.x);

    if (this.attackCooldown <= 0) {
      this.attackCooldown = (stats.attackCd ?? 800) / 1000;
      aim.takeDamage(stats.damage ?? 8);
      this.world.onAttack(this, aim);
    }
  }

  /** 站着不动时，士兵会自动寻找视野内的敌人 */
  private tickIdle(dt: number): void {
    if (this.kind !== 'soldier') return;

    const stats = UNIT_STATS.soldier;
    const sight = stats.sight ?? 200;

    let best: Damageable | null = null;
    let bestDist = sight;

    for (const enemy of this.world.enemiesOf(this.team)) {
      const dist = Math.hypot(enemy.x - this.x, enemy.y - this.y);
      if (dist < bestDist) {
        bestDist = dist;
        best = enemy;
      }
    }

    if (best) {
      this.target = best;
      this.state = 'attack';
      this.order = 'attack';
      this.repathCooldown = 0;
    }
  }
}
