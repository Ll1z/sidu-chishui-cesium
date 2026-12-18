import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { copyFileSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

// 不使用 fs.cpSync：Node 25（Windows）复制 public 时会原生崩溃（0xC0000409）。
// 这里用显式递归复制，并跳过仅供本地预处理的原始 FABDEM TIFF。
function copyDir(src, dest, filter) {
  mkdirSync(dest, { recursive: true });
  for (const entry of readdirSync(src, { withFileTypes: true })) {
    const from = join(src, entry.name);
    if (filter && !filter(from)) continue;
    const to = join(dest, entry.name);
    if (entry.isDirectory()) copyDir(from, to, filter);
    else if (entry.isFile()) {
      mkdirSync(dirname(to), { recursive: true });
      copyFileSync(from, to);
    }
  }
}

// 静态资源（data / assets / terrain / vendor）放在 public/ 下，
// 构建时原样复制到 dist/ 根目录，保持与离线部署路径一致。
export default defineConfig({
  base: "./",
  plugins: [vue(), {
    name: "copy-runtime-assets",
    apply: "build",
    writeBundle({ dir }) {
      copyDir(resolve("public"), resolve(dir || "dist"), path =>
        !/_FABDEM_.*\.tiff?$/i.test(path),
      );
    },
  }],
  server: {
    host: "127.0.0.1",
    port: 5173,
  },
  preview: {
    host: "127.0.0.1",
    port: 4173,
  },
  build: {
    copyPublicDir: false,
    outDir: "dist",
    emptyOutDir: true,
    // 避免与 public/assets 中的图片目录重名。
    assetsDir: "static",
    chunkSizeWarningLimit: 1600,
  },
});
