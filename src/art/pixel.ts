/**
 * 像素画工具：直接操作 canvas 的单个像素。
 * 这样能做出真正的像素风素材，而不需要引入任何图片文件。
 */

export function makeCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export type Palette = Record<string, string>;

/** 把字符画转成 canvas。'.' 和空格是透明像素。 */
export function fromArt(rows: string[], palette: Palette): HTMLCanvasElement {
  const width = rows.reduce((max, row) => Math.max(max, row.length), 0);
  const canvas = makeCanvas(width, rows.length);
  const ctx = canvas.getContext('2d');

  if (!ctx) return canvas;

  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x += 1) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      const color = palette[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    }
  });

  return canvas;
}

/** 可复现的伪随机数发生器 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pick<T>(rng: () => number, list: T[]): T {
  return list[Math.floor(rng() * list.length) % list.length];
}
