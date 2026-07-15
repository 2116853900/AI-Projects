import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import electron from 'vite-plugin-electron'
import renderer from 'vite-plugin-electron-renderer'
import { fileURLToPath, URL } from 'node:url'
import * as fs from 'node:fs'
import * as path from 'node:path'

// 复制 SQL 迁移文件到 dist-electron/db/migrations,供生产构建使用
function copyMigrationsPlugin() {
  return {
    name: 'copy-migrations',
    closeBundle() {
      const srcDir = path.resolve(process.cwd(), 'electron-main', 'db', 'migrations')
      const destDir = path.resolve(process.cwd(), 'dist-electron', 'db', 'migrations')
      if (!fs.existsSync(srcDir)) return
      fs.mkdirSync(destDir, { recursive: true })
      for (const file of fs.readdirSync(srcDir)) {
        if (file.endsWith('.sql')) {
          fs.copyFileSync(path.join(srcDir, file), path.join(destDir, file))
        }
      }
    },
  }
}

// 复制 preload.cjs 到 dist-electron/preload/preload.cjs
// Electron preload 必须是 CommonJS 格式,而项目 package.json 使用 "type": "module"
// 因此 preload 用 .cjs 文件绕过 ESM 限制,不经过 vite-plugin-electron 编译
function copyPreloadPlugin() {
  return {
    name: 'copy-preload',
    closeBundle() {
      const src = path.resolve(process.cwd(), 'electron-main', 'preload.cjs')
      const destDir = path.resolve(process.cwd(), 'dist-electron', 'preload')
      const dest = path.join(destDir, 'preload.cjs')
      if (!fs.existsSync(src)) {
        console.warn('[copy-preload] Source not found:', src)
        return
      }
      fs.mkdirSync(destDir, { recursive: true })
      fs.copyFileSync(src, dest)
    },
  }
}

export default defineConfig({
  plugins: [
    vue(),
    electron([
      {
        entry: 'electron-main/main.ts',
        vite: {
          build: {
            outDir: 'dist-electron',
            rollupOptions: {
              // piscina 必须 external:它内部用 CJS __dirname 定位 dist/worker.js,
              // 打进 ESM main.js 会在启动时 ReferenceError: __dirname is not defined
              external: [
                'better-sqlite3',
                'electron-store',
                'piscina',
                '@napi-rs/nice',
              ],
            },
          },
        },
      },
      {
        // Worker Thread 入口:打包到 dist-electron/workers/distill-worker-entry.js
        // 使用对象 key 形式,使输出文件路径包含 workers/ 子目录
        // 详见 DistillWorker.ts 路径推导候选(L55)
        entry: {
          'workers/distill-worker-entry': 'electron-main/workers/distill-worker-entry.ts',
          'workers/continue-worker': 'electron-main/workers/continue-worker.ts',
          'workers/reasoning-worker': 'electron-main/workers/reasoning-worker.ts',
          'workers/style-worker': 'electron-main/workers/style-worker.ts',
        },
        vite: {
          build: {
            outDir: 'dist-electron',
            rollupOptions: {
              external: [
                'better-sqlite3',
                'electron-store',
                'piscina',
                '@napi-rs/nice',
              ],
            },
          },
        },
      },
    ]),
    renderer(),
    copyMigrationsPlugin(),
    copyPreloadPlugin(),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
