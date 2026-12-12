import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// vite-plugin-singlefile 会把所有 JS/CSS 内联进 index.html，
// 于是构建产物就是「一个 html 文件」，双击即可在浏览器里直接玩。
export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  build: {
    target: 'es2020',
    cssCodeSplit: false,
    assetsInlineLimit: 100_000_000,
    chunkSizeWarningLimit: 8000,
    reportCompressedSize: false,
    rollupOptions: {
      output: { inlineDynamicImports: true },
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    open: false,
  },
});
