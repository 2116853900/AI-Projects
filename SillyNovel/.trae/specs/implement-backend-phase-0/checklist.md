# Checklist

> 验证 `c:\Users\heor\Documents\AI\SillyNovel` 后端阶段 0(Electron 基础集成)是否满足 spec.md 全部要求。

## 依赖与配置

- [x] `package.json` 含 `electron` ^31 / `better-sqlite3` ^12 / `electron-store` ^10 依赖
- [x] `package.json` 含 `vite-plugin-electron` ^1.1 / `@types/better-sqlite3` 开发依赖
- [x] `package.json` 含 `main` 字段指向 `dist-electron/main.js`
- [x] `package.json` 含 `scripts.dev` / `scripts.build` / `scripts.postinstall`(electron-rebuild)
- [x] `vite.config.ts` 配置 vite-plugin-electron(main 入口 + preload 复制插件)

## 主进程结构

- [x] `electron-main/main.ts` 存在,实现 `app.whenReady()` / `window-all-closed` / `activate` 生命周期
- [x] `BrowserWindow` 配置 `contextIsolation: true`、`nodeIntegration: false`、`preload` 路径正确
- [x] CSP 配置 `default-src 'self'; connect-src 'self' ipc:`,禁止渲染进程直接网络访问
- [x] `app.whenReady()` 中初始化 Logger、DatabaseService、ConfigStore,注册异常捕获

## Logger 模块

- [x] `electron-main/services/Logger.ts` 存在,导出单例 `logger`
- [x] 实现 `info(module, message)` / `warn(module, message)` / `error(module, message, stack?)` / `debug(module, message)` 四个方法
- [x] 日志格式 `[HH:mm:ss.SSS][LEVEL][module] message`(error 附 stack)
- [x] 日志写入 `userData/logs/YYYY-MM-DD.log`
- [x] 单文件超 10MB 滚动为 `YYYY-MM-DD.1.log`
- [x] 旧日志保留 7 天,超期自动删除
- [x] 开发环境同时输出到控制台

## DatabaseService

- [x] `electron-main/services/DatabaseService.ts` 存在,导出单例 `databaseService`
- [x] 实现 `query<T>(sql, params?): T[]`
- [x] 实现 `queryOne<T>(sql, params?): T | undefined`
- [x] 实现 `execute(sql, params?): RunResult`
- [x] 实现 `exec(sql): void`(多语句执行,用于迁移脚本)
- [x] 实现 `transaction<T>(fn: () => T): T`
- [x] 实现 `prepare(sql): Statement`
- [x] 实现 `backup(dest: string): Promise<void>`
- [x] 实现 `close(): void`
- [x] PRAGMA `journal_mode = WAL`、`busy_timeout = 5000`、`foreign_keys = ON` 设置成功

## 数据库迁移

- [x] `electron-main/db/migrations/001_init.sql` 存在,与研发纲要 §9.4 SQL 逐字一致
- [x] `_migrations` 表创建(id TEXT PRIMARY KEY / executed_at INTEGER)
- [x] 12 张应用表全部创建:projects / volumes / chapters / characters / character_fields / character_relations / worldbook_entries / worldbook_inject_stats / style_roles / generation_results / chat_messages / ai_tasks
- [x] `worldbook_entries` 表使用 `keywords` 字段名(非 `triggers`),JSON 数组字符串存储
- [x] 11 个索引全部创建
- [x] 视图 `v_project_overview` 创建
- [x] 迁移服务检查 `_migrations` 表,不重复执行已执行迁移

## electron-store 配置存储

- [x] `electron-main/services/ConfigStore.ts` 存在
- [x] 配置 schema 含 `apiConfig`(endpoint/model/apiKey/maxConcurrency/timeout)、`humanizationDefaults`、`autoSaveInterval`、`lastOpenedProjectId`
- [x] `set` 方法对 apiKey 字段调用 `safeStorage.encryptString` 加密
- [x] `getApiKey()` 方法读取并解密 apiKey,失败返回 null
- [x] 默认值:`endpoint='https://api.deepseek.com/v1'` / `model='deepseek-chat'` / `maxConcurrency=3` / `timeout=30000`

## preload API

- [x] `electron-main/preload.cjs` 存在(CommonJS 格式),使用 `contextBridge.exposeInMainWorld('silly', api)`
- [x] 暴露 `window.silly.settings.get/set`
- [x] 暴露 `window.silly.db.query`(仅开发环境)
- [x] 暴露 `window.silly.dialog.showOpenDialog/showSaveDialog`
- [x] 暴露 `window.silly.window.minimize/maximize/close`
- [x] 暴露 `window.silly.app.getVersion`
- [x] `src/types/electron.d.ts` 声明 `Window.silly` TypeScript 类型

## 全局异常捕获

- [x] `process.on('uncaughtException', ...)` 注册
- [x] `process.on('unhandledRejection', ...)` 注册
- [x] 异常时 Logger 记录 ERROR 级别日志
- [x] 异常时显示 `dialog.showErrorBox` 中文提示
- [x] 应用不自动退出

## TypeScript 类型安全

- [x] `electron-main/types/index.ts` 定义主进程类型(ApiConfig / ProjectSettings 等)
- [x] `src/types/electron.d.ts` 声明 `Window.silly` 接口
- [x] `tsconfig.json` 将 `electron-main/` 加入 include
- [x] `npm run build` 通过,无 TypeScript 错误

## UI 兼容性(红线检查)

- [x] **未修改**任何 `src/` 下的 Vue 组件 `<template>` 结构
- [x] **未修改**任何 `src/` 下的 Vue 组件 `<style scoped>` 样式
- [x] **未修改** `src/styles/tokens.css`
- [x] **未修改** `src/router/index.ts` 路由路径
- [x] **未修改** `src/App.vue` Grid 布局

## 集成验收

- [x] `npm run dev` 启动 Electron 窗口,加载 Vue UI,控制台无报错
- [x] `userData/logs/YYYY-MM-DD.log` 创建成功
- [x] `userData/database.db` 创建成功,含 12 应用表 + _migrations + 11 索引 + 1 视图(v_project_overview)
- [x] 渲染进程 `window.silly.settings.get('apiConfig')` 返回默认值
- [x] 渲染进程 `window.silly.app.getVersion()` 返回版本号
- [x] 渲染进程 `typeof require` 返回 `'undefined'`(nodeIntegration 关闭)
- [x] `npm run build` 生成 `dist/` 和 `dist-electron/`,无错误
