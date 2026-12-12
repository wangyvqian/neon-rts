import Phaser from 'phaser';
import {
  CAM_ZOOM_DEFAULT,
  CAM_ZOOM_MAX,
  CAM_ZOOM_MIN,
  TILE,
  TEAM_PLAYER,
  VIEW_H,
  VIEW_W,
  WORLD_H,
  WORLD_W,
} from '../config';
import { GameMap } from '../world/map';
import { World } from '../game/World';
import type { Damageable } from '../game/target';

const PAN_SPEED = 760;

/** 战斗场景：地图、单位、摄像机和玩家指令都在这里。 */
export class GameScene extends Phaser.Scene {
  private map!: GameMap;
  private world!: World;

  private selBox!: Phaser.GameObjects.Graphics;
  private selRings!: Phaser.GameObjects.Graphics;
  private rallyMarker!: Phaser.GameObjects.Graphics;

  private dragging = false;
  private dragStart = { x: 0, y: 0 };
  private dragNow = { x: 0, y: 0 };

  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private cursors!: {
    up: Phaser.Input.Keyboard.Key;
    down: Phaser.Input.Keyboard.Key;
    left: Phaser.Input.Keyboard.Key;
    right: Phaser.Input.Keyboard.Key;
  };

  constructor() {
    super('Game');
  }

  init(data: { map: GameMap }): void {
    this.map = data.map;
  }

  create(): void {
    const tilemap = this.make.tilemap({
      data: this.map.tiles,
      tileWidth: TILE,
      tileHeight: TILE,
    });
    const tileset = tilemap.addTilesetImage('tiles');
    if (tileset) {
      const layer = tilemap.createLayer(0, tileset);
      if (layer) layer.setDepth(0);
    }

    this.world = new World(this, this.map);
    this.registry.set('world', this.world);
    this.registry.set('gameOver', null);

    this.selRings = this.add.graphics().setDepth(6);
    this.rallyMarker = this.add.graphics().setDepth(7);
    this.selBox = this.add.graphics().setDepth(50);

    const cam = this.cameras.main;
    // 边界放宽半屏，镜头才能把地图边缘的基地放到画面正中
    cam.setBounds(-240, -150, WORLD_W + 480, WORLD_H + 300);
    cam.setZoom(CAM_ZOOM_DEFAULT);
    this.focusOn(this.map.playerBase.x + TILE * 4, this.map.playerBase.y);

    const keyboard = this.input.keyboard;
    if (keyboard) {
      this.keys = keyboard.addKeys('W,A,S,D') as Record<
        string,
        Phaser.Input.Keyboard.Key
      >;
      this.cursors = keyboard.createCursorKeys();
    } else {
      this.keys = {};
      this.cursors = {} as never;
    }

    this.input.mouse?.disableContextMenu();

    // --- 滚轮缩放：注册一次即可 ---
    this.input.on(Phaser.Input.Events.POINTER_WHEEL, (
      pointer: Phaser.Input.Pointer,
      _objects: unknown,
      _deltaX: number,
      deltaY: number,
    ) => {
      const oldZoom = cam.zoom;
      const next = Phaser.Math.Clamp(
        oldZoom + (deltaY > 0 ? -1 : 1),
        CAM_ZOOM_MIN,
        CAM_ZOOM_MAX,
      );

      if (next === oldZoom) return;

      const before = cam.getWorldPoint(pointer.x, pointer.y);
      cam.setZoom(next);
      cam.scrollX += before.x * (next - oldZoom);
      cam.scrollY += before.y * (next - oldZoom);
    });


    this.input.on(Phaser.Input.Events.POINTER_DOWN, (pointer: Phaser.Input.Pointer) => {
      if (this.overHud(pointer)) return;

      if (pointer.button === 0) {
        this.dragging = true;
        this.dragStart = { x: pointer.x, y: pointer.y };
        this.dragNow = { x: pointer.x, y: pointer.y };
      } else if (pointer.button === 2) {
        this.issueOrder(pointer);
      }
    });

    this.input.on(Phaser.Input.Events.POINTER_MOVE, (pointer: Phaser.Input.Pointer) => {
      if (this.dragging) this.dragNow = { x: pointer.x, y: pointer.y };
    });

    this.input.on(Phaser.Input.Events.POINTER_UP, (pointer: Phaser.Input.Pointer) => {
      if (pointer.button !== 0 || !this.dragging) return;
      this.dragging = false;

      const dx = pointer.x - this.dragStart.x;
      const dy = pointer.y - this.dragStart.y;

      if (Math.hypot(dx, dy) < 6) {
        this.clickSelect(pointer);
      } else {
        const a = this.cameras.main.getWorldPoint(this.dragStart.x, this.dragStart.y);
        const b = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
        const picked = this.world.selectInRect({
          x0: a.x,
          y0: a.y,
          x1: b.x,
          y1: b.y,
        });
        this.world.setSelection(picked);
      }
    });

    // Phaser 重启场景不会自动清空显示列表，这里手动收拾上一局的残留
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.children.removeAll(true);
    });

    this.world.onGameOver = (winner) => this.showEnd(winner);
  }

  /** HUD 覆盖区域不参与游戏操作 */
  private overHud(pointer: Phaser.Input.Pointer): boolean {
    if (this.registry.get('helpOpen') === true) return true;
    if (pointer.y < 58 && pointer.x < 250) return true;
    if (pointer.y > VIEW_H - 74) return true;
    // 小地图归 HUD 处理，别让战场点击把选中的单位取消掉
    if (
      pointer.x >= VIEW_W - 202 &&
      pointer.x <= VIEW_W - 10 &&
      pointer.y >= VIEW_H - 212 &&
      pointer.y <= VIEW_H - 84
    ) {
      return true;
    }
    return false;
  }

  /**
   * 供小地图点击调用。
   * Phaser 的 centerOn 不考虑缩放，这里自己算，
   * 保证被点的世界坐标真的落在屏幕正中间。
   */
  focusOn(worldX: number, worldY: number): void {
    const cam = this.cameras.main;
    const halfW = cam.width / (2 * cam.zoom);
    const halfH = cam.height / (2 * cam.zoom);
    cam.setScroll(worldX - halfW, worldY - halfH);
  }

  private clickSelect(pointer: Phaser.Input.Pointer): void {
    const unit = this.world.unitAt(pointer.worldX, pointer.worldY);

    if (unit && unit.team === TEAM_PLAYER) {
      this.world.setSelection([unit]);
      return;
    }

    this.world.clearSelection();
  }

  private issueOrder(pointer: Phaser.Input.Pointer): void {
    if (this.world.finished) return;

    const selected = this.world.selected.filter((u) => !u.dead);
    if (selected.length === 0) return;

    const wx = pointer.worldX;
    const wy = pointer.worldY;

    // 1. 点到敌人 → 进攻
    let target: Damageable | null = null;
    let bestDist = 20;

    for (const enemy of this.world.enemiesOf(TEAM_PLAYER)) {
      const dist = Math.hypot(enemy.x - wx, enemy.y - wy);
      if (dist < bestDist) {
        bestDist = dist;
        target = enemy;
      }
    }

    if (target) {
      for (const unit of selected) unit.orderAttack(target);
      return;
    }

    // 2. 点到自己的基地 → 设集结点 + 走过去
    const base = this.world.baseOf(TEAM_PLAYER);
    if (base && Math.hypot(base.x - wx, base.y - wy) < 34) {
      base.rally = { x: wx, y: wy };
      for (const unit of selected) unit.orderMove(wx, wy);
      return;
    }

    // 3. 点到矿 → 采集
    for (const mine of this.world.map.mines) {
      if (Math.hypot(mine.x - wx, mine.y - wy) > 22) continue;
      let sent = 0;
      for (const unit of selected) {
        if (unit.kind !== 'worker') continue;
        unit.orderGather(mine);
        sent += 1;
      }
      if (sent > 0) return;
    }

    // 4. 其余情况 → 移动
    for (const unit of selected) unit.orderMove(wx, wy);
  }

  /**
   * 结算界面交给 HUD 场景去画：HUD 的摄像机没有缩放，
   * 用世界坐标画遮罩会因为主摄像机 zoom 而错位。
   */
  private showEnd(winner: number): void {
    this.registry.set('gameOver', winner);

    // Phaser 4 的 scene.start() 会先停掉当前场景，
    // 所以重开必须由战斗场景自己发起，不能让 HUD 来调。
    this.input.keyboard?.once('keydown-SPACE', () => {
      this.scene.start('Game', { map: this.map });
    });
  }

  override update(time: number, delta: number): void {
    const dt = delta / 1000;
    const cam = this.cameras.main;

    if (!this.world.finished) {
      this.world.update(dt);
    }

    // --- 摄像机平移 ---
    let dx = 0;
    let dy = 0;

    if (this.keys.A?.isDown || this.cursors.left?.isDown) dx -= 1;
    if (this.keys.D?.isDown || this.cursors.right?.isDown) dx += 1;
    if (this.keys.W?.isDown || this.cursors.up?.isDown) dy -= 1;
    if (this.keys.S?.isDown || this.cursors.down?.isDown) dy += 1;

    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy) || 1;
      cam.scrollX += (dx / len) * PAN_SPEED * dt * cam.zoom;
      cam.scrollY += (dy / len) * PAN_SPEED * dt * cam.zoom;
    }

    // --- 选中框 ---
    this.selBox.clear();
    if (this.dragging) {
      const x = Math.min(this.dragStart.x, this.dragNow.x);
      const y = Math.min(this.dragStart.y, this.dragNow.y);
      const w = Math.abs(this.dragNow.x - this.dragStart.x);
      const h = Math.abs(this.dragNow.y - this.dragStart.y);

      this.selBox.fillStyle(0x3fa9f5, 0.12);
      this.selBox.fillRect(x, y, w, h);
      this.selBox.lineStyle(1, 0x9fd8ff, 0.9);
      this.selBox.strokeRect(x, y, w, h);
    }

    // --- 选中单位脚下的圈 ---
    this.selRings.clear();
    for (const unit of this.world.selected) {
      if (unit.dead) continue;
      this.selRings.lineStyle(1.5, 0x9fd8ff, 0.95);
      this.selRings.strokeCircle(unit.x, unit.y + 4, 8);
    }

    // --- 集结点 ---
    this.rallyMarker.clear();
    const base = this.world.baseOf(TEAM_PLAYER);
    if (base) {
      this.rallyMarker.lineStyle(1.5, 0xf2c14e, 0.9);
      this.rallyMarker.strokeCircle(base.rally.x, base.rally.y, 7);
      this.rallyMarker.lineBetween(base.rally.x - 4, base.rally.y, base.rally.x + 4, base.rally.y);
      this.rallyMarker.lineBetween(base.rally.x, base.rally.y - 4, base.rally.x, base.rally.y + 4);
    }
  }
}
