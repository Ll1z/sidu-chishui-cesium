import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

// 静态资源（data / assets / terrain / vendor）放在 public/ 下，
// 构建时原样复制到 dist/ 根目录，保持与离线部署路径一致。
export default defineConfig({
  base: "./",
  plugins: [vue()],
  server: {
    host: "127.0.0.1",
    port: 5173,
  },
  preview: {
    host: "127.0.0.1",
    port: 4173,
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    // 避免与 public/assets 中的图片目录重名。
    assetsDir: "static",
    chunkSizeWarningLimit: 1600,
  },
});
