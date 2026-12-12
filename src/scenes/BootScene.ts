import Phaser from 'phaser';
import { buildTileset } from '../art/tileset';
import { createUnitTextures } from '../art/sprites';
import { buildMinimap } from '../world/minimap';
import { generateMap } from '../world/map';

/** 启动场景：生成贴图、生成地图，然后进入战斗场景。 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    this.textures.addCanvas('tiles', buildTileset());
    createUnitTextures(this);

    const map = generateMap(20261212);
    this.textures.addCanvas('minimap', buildMinimap(map));

    // 存进 registry，重开一局时直接复用同一张地图
    this.registry.set('map', map);

    // HUD 常驻运行，战斗场景重启时不用反复销毁重建
    this.scene.launch('Hud');
    this.scene.start('Game', { map });
  }
}
