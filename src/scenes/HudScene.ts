import Phaser from 'phaser';
import { TILE, TEAM_PLAYER, UNIT_STATS, VIEW_H, VIEW_W } from '../config';
import type { World } from '../game/World';
import type { Unit } from '../game/Unit';

const MONO = 'monospace';

interface Button {
  box: Phaser.GameObjects.Rectangle;
  text: Phaser.GameObjects.Text;
  cost?: number;
}

/** HUD 是与战斗场景并行运行的独立场景，只读 world 状态，不反向驱动模拟。 */
export class HudScene extends Phaser.Scene {
  private goldText!: Phaser.GameObjects.Text;
  private popText!: Phaser.GameObjects.Text;
  private infoText!: Phaser.GameObjects.Text;
  private minimap!: Phaser.GameObjects.Image;
  private dots!: Phaser.GameObjects.Graphics;
  private buttons: Button[] = [];
  private endShown = false;
  private endObjects: Phaser.GameObjects.GameObject[] = [];
  private helpObjects: Phaser.GameObjects.GameObject[] = [];

  constructor() {
    super('Hud');
  }

  create(): void {
    const graphics = this.add.graphics().setDepth(0);

    // 左上角信息面板
    graphics.fillStyle(0x0d1226, 0.86);
    graphics.fillRect(0, 0, 250, 58);
    graphics.lineStyle(1, 0x3fa9f5, 0.5);
    graphics.strokeRect(0, 0, 250, 58);

    // 底部选中信息面板
    graphics.fillStyle(0x0d1226, 0.86);
    graphics.fillRect(0, VIEW_H - 74, 330, 74);
    graphics.lineStyle(1, 0x3fa9f5, 0.5);
    graphics.strokeRect(0, VIEW_H - 74, 330, 74);

    // 底部建造面板
    graphics.fillStyle(0x0d1226, 0.86);
    graphics.fillRect(VIEW_W / 2 - 210, VIEW_H - 74, 420, 74);
    graphics.lineStyle(1, 0x3fa9f5, 0.5);
    graphics.strokeRect(VIEW_W / 2 - 210, VIEW_H - 74, 420, 74);

    const style: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: MONO,
      fontSize: '14px',
      color: '#e2e8f0',
    };

    this.goldText = this.add.text(12, 9, '黄金 0', style).setDepth(2);
    this.popText = this.add.text(12, 31, '人口 0/24', style).setDepth(2);
    this.infoText = this.add.text(12, VIEW_H - 62, '未选择单位', style).setDepth(2);

    // 建造按钮
    const buttonY = VIEW_H - 52;
    this.makeButton(VIEW_W / 2 - 198, buttonY, 96, 26, '工兵 50', () => this.enqueue('worker'), 50);
    this.makeButton(VIEW_W / 2 - 96, buttonY, 96, 26, '士兵 75', () => this.enqueue('soldier'), 75);
    this.makeButton(VIEW_W / 2 + 6, buttonY, 96, 26, '全选工人', () => this.selectKind('worker'));
    this.makeButton(VIEW_W / 2 + 108, buttonY, 96, 26, '全选士兵', () => this.selectKind('soldier'));

    // H 键打开新手手册
    this.input.keyboard?.on('keydown-H', () => this.toggleHelp());

    // 小地图
    const mapW = 96 * 2;
    const mapH = 64 * 2;
    this.minimap = this.add
      .image(VIEW_W - mapW - 10, VIEW_H - mapH - 84, 'minimap')
      .setOrigin(0, 0)
      .setScale(2)
      .setDepth(2);

    graphics.lineStyle(1, 0x3fa9f5, 0.6);
    graphics.strokeRect(
      this.minimap.x,
      this.minimap.y,
      mapW,
      mapH,
    );

    this.dots = this.add.graphics().setDepth(3);

    this.input.on(Phaser.Input.Events.POINTER_DOWN, (pointer: Phaser.Input.Pointer) => {
      const bounds = this.minimap.getBounds();
      if (
        pointer.x >= bounds.left &&
        pointer.x <= bounds.right &&
        pointer.y >= bounds.top &&
        pointer.y <= bounds.bottom
      ) {
        const localX = (pointer.x - this.minimap.x) / this.minimap.scaleX;
        const localY = (pointer.y - this.minimap.y) / this.minimap.scaleY;
        const game = this.scene.get('Game') as unknown as
          | { focusOn(x: number, y: number): void }
          | null;

        game?.focusOn(localX * TILE, localY * TILE);
      }
    });
  }

  private makeButton(
    x: number,
    y: number,
    width: number,
    height: number,
    label: string,
    onClick: () => void,
    cost?: number,
  ): void {
    const box = this.add
      .rectangle(x, y, width, height, 0x1b2740)
      .setOrigin(0, 0)
      .setStrokeStyle(1, 0x3fa9f5, 0.8)
      .setDepth(2)
      .setInteractive({ useHandCursor: true });

    const text = this.add
      .text(x + width / 2, y + height / 2, label, {
        fontFamily: MONO,
        fontSize: '13px',
        color: '#e2e8f0',
      })
      .setOrigin(0.5)
      .setDepth(3);

    box.on(Phaser.Input.Events.POINTER_DOWN, () => {
      onClick();
    });

    this.buttons.push({ box, text, cost });
  }

  private world(): World | undefined {
    return this.registry.get('world') as World | undefined;
  }

  private enqueue(kind: 'worker' | 'soldier'): void {
    const world = this.world();
    const base = world?.baseOf(TEAM_PLAYER);
    if (!world || !base) return;
    if (world.teams[TEAM_PLAYER].gold < UNIT_STATS[kind].cost) return;
    base.queue.push(kind);
  }

  private selectKind(kind: 'worker' | 'soldier'): void {
    const world = this.world();
    if (!world) return;
    world.setSelection(world.unitsOf(TEAM_PLAYER).filter((u) => u.kind === kind && !u.dead));
  }

  /** 新手手册：H 键开关 */
  private toggleHelp(): void {
    if (this.helpObjects.length > 0) {
      for (const object of this.helpObjects) object.destroy();
      this.helpObjects = [];
      this.registry.set('helpOpen', false);
      return;
    }

    const shade = this.add
      .rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W, VIEW_H, 0x050914, 0.88)
      .setOrigin(0.5)
      .setDepth(300);

    const panel = this.add
      .rectangle(VIEW_W / 2, VIEW_H / 2 - 8, 660, 430, 0x0d1226, 0.99)
      .setOrigin(0.5)
      .setStrokeStyle(1, 0x3fa9f5, 0.8)
      .setDepth(301);

    const title = this.add
      .text(VIEW_W / 2, VIEW_H / 2 - 196, 'NEON RTS · 新手手册', {
        fontFamily: MONO,
        fontSize: '20px',
        color: '#9fd8ff',
        fontStyle: 'bold',
      })
      .setOrigin(0.5)
      .setDepth(302);

    const controls = [
      '操作速查',
      '',
      '左键点单位      选中',
      '左键拖框        框选己方单位',
      '右键点敌人      进攻',
      '右键点基地      强攻这个基地',
      '右键点金矿      派工兵去挖矿',
      '右键点自己基地  设置集结点',
      '右键点空地      移动',
      'W A S D / 方向键  移动镜头',
      '滚轮            缩放画面',
      '点右下角小地图  镜头跳转',
      'H               打开/关闭本手册',
      '空格            结算界面重开',
    ].join('\n');

    const howto = [
      '第一局照着做（约 2 分钟）',
      '',
      '1. 点「工兵 50」三次，先攒经济',
      '2. 等工兵自动挖矿，左上角黄金上涨',
      '3. 黄金够了点「士兵 75」，攒到 6 个',
      '4. 点「全选士兵」',
      '5. 点右下角小地图上的红方基地',
      '6. 在敌方基地上点右键，士兵推进',
      '',
      '目标：推掉红色基地即获胜。',
      '兵不够 6 个别急着冲，会在路上被打散。',
      '电脑约 2 分半后开始来打你，守不住就补兵。',
    ].join('\n');

    const left = this.add
      .text(VIEW_W / 2 - 300, VIEW_H / 2 - 160, controls, {
        fontFamily: MONO,
        fontSize: '13px',
        color: '#e2e8f0',
        lineSpacing: 4,
      })
      .setOrigin(0, 0)
      .setDepth(302);

    const right = this.add
      .text(VIEW_W / 2 + 20, VIEW_H / 2 - 160, howto, {
        fontFamily: MONO,
        fontSize: '13px',
        color: '#f2c14e',
        lineSpacing: 4,
      })
      .setOrigin(0, 0)
      .setDepth(302);

    const hint = this.add
      .text(VIEW_W / 2, VIEW_H / 2 + 178, '按 H 关闭', {
        fontFamily: MONO,
        fontSize: '14px',
        color: '#8296c4',
      })
      .setOrigin(0.5)
      .setDepth(302);

    this.helpObjects = [shade, panel, title, left, right, hint];
    this.registry.set('helpOpen', true);
  }

  /** 结算遮罩画在 HUD 场景里：这里的摄像机是 1:1 的屏幕坐标 */
  private showEndOverlay(winner: number): void {
    if (this.endShown) return;
    this.endShown = true;

    const win = winner === 0;

    this.endObjects.push(
      this.add
        .rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W, VIEW_H, 0x050914, 0.74)
        .setOrigin(0.5)
        .setDepth(200),
    );

    this.endObjects.push(
      this.add
        .text(VIEW_W / 2, VIEW_H / 2 - 30, win ? '胜 利' : '战 败', {
          fontFamily: 'monospace',
          fontSize: '46px',
          color: win ? '#4ade80' : '#f2544b',
          fontStyle: 'bold',
        })
        .setOrigin(0.5)
        .setDepth(201),
    );

    this.endObjects.push(
      this.add
        .text(VIEW_W / 2, VIEW_H / 2 + 30, '按 空格 重新开始', {
          fontFamily: 'monospace',
          fontSize: '16px',
          color: '#e2e8f0',
        })
        .setOrigin(0.5)
        .setDepth(201),
    );

  }

  /** 战斗场景重开后把遮罩撤掉 */
  private clearEndOverlay(): void {
    for (const object of this.endObjects) object.destroy();
    this.endObjects = [];
    this.endShown = false;
  }

  override update(): void {
    const world = this.world();
    if (!world) return;
    if (!this.infoText.active || !this.goldText.active) return;

    const winner = this.registry.get('gameOver') as number | null;
    if (winner !== null && winner !== undefined) {
      this.showEndOverlay(winner);
    } else if (this.endShown) {
      this.clearEndOverlay();
    }

    const team = world.teams[TEAM_PLAYER];

    this.goldText.setText(`黄金 ${Math.floor(team.gold)}`);
    this.popText.setText(`人口 ${team.pop}/${team.popCap}`);

    const selected = world.selected.filter((u) => !u.dead);
    if (selected.length === 0) {
      this.infoText.setText('未选择单位');
      this.infoText.setColor('#e2e8f0');
    } else if (selected.length === 1) {
      const unit = selected[0];
      this.infoText.setText(
        `${unit.kind === 'worker' ? '工兵' : '士兵'}  HP ${Math.ceil(unit.hp)}/${unit.maxHp}  ${unit.state}`,
      );
      this.infoText.setColor('#9fd8ff');
    } else {
      this.infoText.setText(`已选择 ${selected.length} 个单位`);
      this.infoText.setColor('#9fd8ff');
    }

    // 按钮可用状态
    for (const button of this.buttons) {
      if (button.cost === undefined) continue;
      const affordable = team.gold >= button.cost && team.pop < team.popCap;
      button.box.setFillStyle(affordable ? 0x1b2740 : 0x171b26, 1);
      button.text.setColor(affordable ? '#e2e8f0' : '#5b6478');
    }

    // 小地图上的单位点与视野框
    this.dots.clear();

    for (const unit of world.units) {
      if (unit.dead) continue;
      const color = unit.team === TEAM_PLAYER ? 0x3fa9f5 : 0xf2544b;
      this.dots.fillStyle(color, 1);
      this.dots.fillRect(
        this.minimap.x + (unit.x / TILE) * 2 - 1,
        this.minimap.y + (unit.y / TILE) * 2 - 1,
        3,
        3,
      );
    }

    const cam = this.scene.get('Game') as unknown as
      | { cameras: Phaser.Cameras.Scene2D.CameraManager }
      | null;
    const main = cam?.cameras?.main;
    if (main) {
      const halfW = main.width / 2 / main.zoom;
      const halfH = main.height / 2 / main.zoom;
      const centerX = main.scrollX + main.width / 2 / main.zoom;
      const centerY = main.scrollY + main.height / 2 / main.zoom;

      this.dots.lineStyle(1, 0xffffff, 0.8);
      this.dots.strokeRect(
        this.minimap.x + (centerX - halfW) * 2 / TILE,
        this.minimap.y + (centerY - halfH) * 2 / TILE,
        (halfW * 2 * 2) / TILE,
        (halfH * 2 * 2) / TILE,
      );
    }
  }
}
