import Phaser from 'phaser';
import { TEAM_PLAYER, TILE, UNIT_STATS, UnitKind } from '../config';
import type { World } from './World';
import type { Damageable } from './target';

export class Building implements Damageable {
  readonly scene: Phaser.Scene;
  readonly world: World;
  readonly team: number;
  readonly kind = 'base';

  x: number;
  y: number;
  tx: number;
  ty: number;

  /** 玩家基地更耐打，电脑基地更脆：新手要能赢 */
  hp: number;
  readonly maxHp: number;
  dead = false;

  sprite: Phaser.GameObjects.Image;
  private hpBarBg: Phaser.GameObjects.Rectangle;
  private hpBar: Phaser.GameObjects.Rectangle;

  queue: UnitKind[] = [];
  private building: { kind: UnitKind; remaining: number } | null = null;
  rally = { x: 0, y: 0 };

  constructor(scene: Phaser.Scene, world: World, team: number, tx: number, ty: number) {
    this.scene = scene;
    this.world = world;
    this.team = team;
    this.maxHp = team === TEAM_PLAYER ? 900 : 450;
    this.hp = this.maxHp;
    this.tx = tx;
    this.ty = ty;
    this.x = tx * TILE + TILE / 2;
    this.y = ty * TILE + TILE / 2;

    this.sprite = scene.add.image(this.x, this.y, `base${team}`).setOrigin(0.5, 0.5);

    this.hpBarBg = scene.add.rectangle(this.x, this.y - 24, 34, 3, 0x1a1d29).setOrigin(0.5);
    this.hpBar = scene.add.rectangle(this.x - 17, this.y - 24, 34, 3, 0x4ade80).setOrigin(0, 0.5);

    this.rally = { x: this.x, y: this.y };
  }

  /** 队列里 + 正在造的，总共还欠多少个 */
  get pendingCount(): number {
    return this.queue.length + (this.building ? 1 : 0);
  }

  get isPlayerBuilding(): boolean {
    return this.team === TEAM_PLAYER;
  }

  takeDamage(amount: number): void {
    if (this.dead) return;
    this.hp -= amount;
    if (this.hp <= 0) {
      this.hp = 0;
      this.dead = true;
      this.world.onBuildingDied(this);
    }
  }

  update(dt: number): void {
    if (this.dead) return;

    const ratio = Math.max(0, this.hp / this.maxHp);
    this.hpBarBg.setPosition(this.x, this.y - 24);
    this.hpBar.setPosition(this.x - 17, this.y - 24);
    this.hpBar.width = 34 * ratio;
    this.hpBar.setFillStyle(ratio > 0.35 ? 0x4ade80 : 0xf87171, 1);

    if (!this.building && this.queue.length > 0) {
      const kind = this.queue[0];
      const stats = UNIT_STATS[kind];
      const team = this.world.teams[this.team];

      if (team.gold >= stats.cost && team.pop < team.popCap) {
        team.gold -= stats.cost;
        this.queue.shift();
        this.building = { kind, remaining: stats.buildTime };
      }
    }

    if (this.building) {
      this.building.remaining -= dt;
      if (this.building.remaining <= 0) {
        this.spawnUnit(this.building.kind);
        this.building = null;
      }
    }
  }

  private spawnUnit(kind: UnitKind): void {
    const spot = this.world.findSpawnTile(this.tx, this.ty);
    const unit = this.world.addUnit(kind, this.team, spot.x, spot.y);

    // 已经被自动派去采矿的工人，就不要再用集结点指令覆盖掉
    if (unit.order === 'none') {
      unit.orderMove(this.rally.x, this.rally.y);
    }
  }
}
