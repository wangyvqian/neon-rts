import Phaser from 'phaser';
import { fromArt, makeCanvas, mulberry32 } from './pixel';
import { PALETTE } from './palette';

/**
 * 单位用字符画定义，一格就是一个像素。
 * 换队只需要换调色板里的队色，不用维护两套图。
 */

const WORKER_ART = [
  '................',
  '................',
  '....dddddddd....',
  '...dhhhhhhhhd...',
  '...dhsssssssd...',
  '...dshssssssd...',
  '...dsssssssss...',
  '...dssssssssd...',
  '...dbbbbbbbbb...',
  '..dbbbbbbbbbb...',
  '..dbbbbbbbbbbb..',
  '..dbb..bbbbb....',
  '..dbb..bbbbb....',
  '..dgg..dgg......',
  '..ddd..ddd......',
  '................',
];

const SOLDIER_ART = [
  '................',
  '................',
  '....dddddddd....',
  '...dhhhhhhhhd...',
  '...dhsssssssd...',
  '...dshssssssd...',
  '...dsssssssss...',
  '...dssssssssd...',
  '..dbbbbbbbbbb...',
  '..dbbbbbbbbbbb..',
  '.dbbbbbbbbbbbk..',
  '.dbbbbbbbbbb.kk.',
  '.dbb..bbbbb..kk.',
  '.dgg..dgg.......',
  '.ddd..ddd.......',
  '................',
];

const MINE_ART = [
  '................',
  '................',
  '......dddd......',
  '.....dyyyyd.....',
  '....dyyyyyyd....',
  '....dyyyyyyd....',
  '...dyyyyyyyyd...',
  '...dyygggydd....',
  '...dyygggyyyd...',
  '..dyyyyygyyyyd..',
  '..dyyygggyyyyd..',
  '..dyyggggyyyyd..',
  '...dyyyyyyyyd...',
  '....dyyyyyyd....',
  '.....dddddd.....',
  '................',
];

function unitPalette(team: number): Record<string, string> {
  const body = team === 0 ? PALETTE.teamPlayer : PALETTE.teamAi;
  const dark = team === 0 ? PALETTE.teamPlayerDark : PALETTE.teamAiDark;

  return {
    d: PALETTE.outline,
    h: PALETTE.hair,
    s: PALETTE.skin,
    b: body,
    g: dark,
    k: PALETTE.grayDark,
    w: PALETTE.white,
  };
}

/** 基地：32x32，用矩形直接画，比手写字符画更省事也更可控 */
function drawBase(team: number): HTMLCanvasElement {
  const canvas = makeCanvas(32, 32);
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const body = team === 0 ? PALETTE.teamPlayer : PALETTE.teamAi;
  const dark = team === 0 ? PALETTE.teamPlayerDark : PALETTE.teamAiDark;
  const light = team === 0 ? PALETTE.teamPlayerLight : PALETTE.teamAiLight;
  const rng = mulberry32(team === 0 ? 1337 : 7331);

  // 主体
  ctx.fillStyle = dark;
  ctx.fillRect(0, 8, 32, 24);
  ctx.fillStyle = body;
  ctx.fillRect(2, 10, 28, 20);

  // 城垛
  ctx.fillStyle = dark;
  for (let x = 1; x < 32; x += 8) {
    ctx.fillRect(x, 4, 5, 6);
  }
  ctx.fillStyle = body;
  for (let x = 1; x < 32; x += 8) {
    ctx.fillRect(x + 1, 5, 3, 4);
  }

  // 墙面砖缝
  ctx.fillStyle = dark;
  for (let y = 13; y < 30; y += 4) {
    ctx.fillRect(2, y, 28, 1);
  }

  // 高光边
  ctx.fillStyle = light;
  ctx.fillRect(2, 10, 28, 1);
  ctx.fillRect(3, 11, 1, 18);

  // 大门
  ctx.fillStyle = PALETTE.outline;
  ctx.fillRect(12, 20, 8, 12);
  ctx.fillStyle = PALETTE.grayDark;
  ctx.fillRect(13, 21, 6, 11);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillRect(13, 25, 6, 2);

  // 旗帜
  ctx.fillStyle = PALETTE.grayDark;
  ctx.fillRect(4, 0, 1, 6);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillRect(5, 1, 5, 3);

  // 一点噪点，避免死板
  for (let i = 0; i < 26; i += 1) {
    const x = 2 + Math.floor(rng() * 28);
    const y = 11 + Math.floor(rng() * 19);
    ctx.fillStyle = rng() > 0.5 ? light : dark;
    ctx.fillRect(x, y, 1, 1);
  }

  return canvas;
}

/** 把所有程序化生成的贴图注册进 Phaser 的纹理管理器 */
export function createUnitTextures(scene: Phaser.Scene): void {
  const workerPalette = unitPalette(0);
  const soldierPalette = unitPalette(0);

  const worker0 = fromArt(WORKER_ART, workerPalette);
  const soldier0 = fromArt(SOLDIER_ART, soldierPalette);
  const worker1 = fromArt(WORKER_ART, unitPalette(1));
  const soldier1 = fromArt(SOLDIER_ART, unitPalette(1));
  const mine = fromArt(MINE_ART, {
    d: PALETTE.goldDark,
    y: PALETTE.gold,
    g: PALETTE.white,
  });

  scene.textures.addCanvas('worker0', worker0);
  scene.textures.addCanvas('worker1', worker1);
  scene.textures.addCanvas('soldier0', soldier0);
  scene.textures.addCanvas('soldier1', soldier1);
  scene.textures.addCanvas('mine', mine);
  scene.textures.addCanvas('base0', drawBase(0));
  scene.textures.addCanvas('base1', drawBase(1));

  // 死亡特效用的白色圆点
  const dot = makeCanvas(8, 8);
  const dotCtx = dot.getContext('2d');
  if (dotCtx) {
    dotCtx.fillStyle = '#ffffff';
    dotCtx.beginPath();
    dotCtx.arc(4, 4, 3.5, 0, Math.PI * 2);
    dotCtx.fill();
  }
  scene.textures.addCanvas('dot', dot);
}
