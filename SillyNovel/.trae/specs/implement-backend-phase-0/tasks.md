# Tasks

> 目标:实现 SillyNovel 后端阶段 0(Electron 基础集成),满足 spec.md 全部要求。
> 权威依据:《SillyNovel 核心研发纲要(最终版)》+《后端技术实施方案 v1.1》§4.1

- [x] Task 1: 安装依赖与配置 vite-plugin-electron
  - [ ] SubTask 1.1: 安装生产依赖(`electron` ^31 / `better-sqlite3` ^11 / `electron-store` ^10)
  - [ ] SubTask 1.2: 安装开发依赖(`vite-plugin-electron` ^0.30 / `vite-plugin-electron-renderer` ^0.14 / `@types/better-sqlite3`)
  - [ ] SubTask 1.3: 修改 `vite.config.ts`,添加 vite-plugin-electron 配置(main/preload 入口)
  - [ ] SubTask 1.4: 修改 `package.json`,添加 `main` 字段、`scripts.dev` / `scripts.build` / `scripts.postinstall`(electron-rebuild)
  - **验证**:`npm run dev` 启动后 Electron 窗口加载 `http://localhost:5173`,控制台无报错

- [x] Task 2: 创建主进程入口 `electron-main/main.ts`
  - [ ] SubTask 2.1: 创建 `electron-main/main.ts`,实现 `app.whenReady()` / `window-all-closed` / `activate` 生命周期
  - [ ] SubTask 2.2: 创建 `BrowserWindow`,配置 `webPreferences.contextIsolation: true`、`webPreferences.nodeIntegration: false`、`webPreferences.preload: path.join(__dirname, '../preload/index.js')`
  - [ ] SubTask 2.3: 配置 CSP(通过 `session.defaultSession.webRequest.onHeadersReceived` 注入 `Content-Security-Policy: default-src 'self'; connect-src 'self' ipc:`)
  - [ ] SubTask 2.4: 在 `app.whenReady()` 中初始化 Logger、DatabaseService、electron-store,注册全局异常捕获
  - **验证**:应用启动后窗口显示现有 Vue UI,渲染进程无法访问 `require` / `process`

- [x] Task 3: 实现 Logger 模块
  - [ ] SubTask 3.1: 创建 `electron-main/services/Logger.ts`,实现 `info` / `warn` / `error` / `debug` 四个级别方法
  - [ ] SubTask 3.2: 日志格式:`[HH:mm:ss.SSS][LEVEL][module] message\nstack`(error 级别附 stack)
  - [ ] SubTask 3.3: 日志文件路径:`userData/logs/YYYY-MM-DD.log`,单文件超 10MB 滚动为 `YYYY-MM-DD.1.log`
  - [ ] SubTask 3.4: 保留 7 天日志,超期自动删除(启动时检查)
  - [ ] SubTask 3.5: 开发环境(`process.env.NODE_ENV === 'development'`)同时输出到控制台(`console.log/warn/error`)
  - [ ] SubTask 3.6: 导出单例 `logger`,提供 `logger.info('module', 'message')` 签名
  - **验证**:调用 `logger.info('test', 'hello')` 后,`userData/logs/YYYY-MM-DD.log` 含对应行

- [x] Task 4: 实现 DatabaseService
  - [ ] SubTask 4.1: 创建 `electron-main/services/DatabaseService.ts`,基于 `better-sqlite3`
  - [ ] SubTask 4.2: 实现 `constructor(dbPath: string)`,打开数据库并设置 PRAGMA `journal_mode = WAL`、`busy_timeout = 5000`、`foreign_keys = ON`
  - [ ] SubTask 4.3: 实现 `query<T>(sql: string, params?: any[]): T[]`(返回多行)
  - [ ] SubTask 4.4: 实现 `queryOne<T>(sql: string, params?: any[]): T | undefined`(返回单行)
  - [ ] SubTask 4.5: 实现 `execute(sql: string, params?: any[]): RunResult`(INSERT/UPDATE/DELETE,返回 `{ changes, lastInsertRowid }`)
  - [ ] SubTask 4.6: 实现 `transaction<T>(fn: () => T): T`(包裹 BEGIN/COMMIT/ROLLBACK)
  - [ ] SubTask 4.7: 实现 `prepare(sql: string): Statement`(返回预编译语句)
  - [ ] SubTask 4.8: 实现 `backup(dest: string): Promise<void>`(调用 `db.backup(dest)`,供错误报告导出使用)
  - [ ] SubTask 4.9: 实现 `close(): void`(关闭数据库连接)
  - [ ] SubTask 4.10: 导出单例 `databaseService`(在 `main.ts` 初始化后全局可用)
  - **验证**:`databaseService.query('SELECT 1 as n')` 返回 `[{ n: 1 }]`

- [x] Task 5: 编写数据库迁移脚本
  - [ ] SubTask 5.1: 创建 `electron-main/db/migrations/001_init.sql`,内容与研发纲要 §9.4 SQL 逐字一致
  - [ ] SubTask 5.2: 创建 `_migrations` 表:`id` TEXT PRIMARY KEY / `executed_at` INTEGER NOT NULL
  - [ ] SubTask 5.3: 创建 12 张应用表(`projects` / `volumes` / `chapters` / `characters` / `character_fields` / `character_relations` / `worldbook_entries` / `worldbook_inject_stats` / `style_roles` / `generation_results` / `chat_messages` / `ai_tasks`)— 字段名、类型、默认值、外键与研发纲要 §9.4 完全一致
  - [ ] SubTask 5.4: 创建 11 个索引(研发纲要 §9.4 中所有 CREATE INDEX 语句)
  - [ ] SubTask 5.5: 创建视图 `v_project_overview`(研发纲要 §9.4)
  - [ ] SubTask 5.6: 实现 `MigrationService.runMigrations()`:检查 `_migrations` 表,执行未执行的迁移,记录执行时间
  - **验证**:首次启动后 `sqlite3 database.db ".tables"` 显示 12 张应用表 + `_migrations`;`.indexes` 显示 11 个索引;`.schema v_project_overview` 显示视图定义

- [x] Task 6: 实现 electron-store 配置存储
  - [ ] SubTask 6.1: 创建 `electron-main/services/ConfigStore.ts`,基于 `electron-store`
  - [ ] SubTask 6.2: 定义配置 schema:`apiConfig`(endpoint/model/apiKey(加密)/maxConcurrency/timeout)、`humanizationDefaults`、`autoSaveInterval`、`lastOpenedProjectId`
  - [ ] SubTask 6.3: 实现 `get<T>(key: string, defaultValue: T): T`
  - [ ] SubTask 6.4: 实现 `set(key: string, value: any): void`(apiKey 字段自动调用 `safeStorage.encryptString` 加密)
  - [ ] SubTask 6.5: 实现 `getApiKey(): string | null`(读取并解密 apiKey,失败返回 null)
  - [ ] SubTask 6.6: 默认值:`apiConfig.endpoint='https://api.deepseek.com/v1'` / `apiConfig.model='deepseek-chat'` / `apiConfig.maxConcurrency=3` / `apiConfig.timeout=30000`
  - **验证**:`ConfigStore.set('apiConfig.apiKey', 'sk-test')` 后 `config.json` 中 apiKey 字段为加密字符串;`getApiKey()` 返回 `'sk-test'`

- [x] Task 7: 编写 preload.ts 与 IPC 骨架
  - [ ] SubTask 7.1: 创建 `electron-main/preload.ts`
  - [ ] SubTask 7.2: 通过 `contextBridge.exposeInMainWorld('silly', api)` 暴露单一入口
  - [ ] SubTask 7.3: 注册以下命名空间的 API 骨架(阶段 0 仅返回默认值或空实现):
    - `window.silly.settings.get(key)` / `set(key, value)` — invoke `settings:get` / `settings:set`
    - `window.silly.db.query(sql, params)` — invoke `db:query`(仅开发环境可用)
    - `window.silly.dialog.showOpenDialog(options)` / `showSaveDialog(options)` — invoke `dialog:open` / `dialog:save`
    - `window.silly.window.minimize()` / `maximize()` / `close()` — invoke `window:minimize` / `window:maximize` / `window:close`
    - `window.silly.app.getVersion()` — invoke `app:version`
  - [ ] SubTask 7.4: 创建 `src/types/electron.d.ts`,声明 `window.silly` 的 TypeScript 类型
  - [ ] SubTask 7.5: 在 `main.ts` 注册对应的 `ipcMain.handle` 骨架(阶段 0 仅 settings/db/dialog/window 实现,其他频道留空)
  - **验证**:渲染进程执行 `window.silly.settings.get('apiConfig')` 返回默认值;`window.silly.app.getVersion()` 返回 `package.json` 版本号

- [x] Task 8: 全局异常捕获与中文错误提示
  - [ ] SubTask 8.1: 在 `main.ts` 注册 `process.on('uncaughtException', ...)` 和 `process.on('unhandledRejection', ...)`
  - [ ] SubTask 8.2: 异常时调用 `logger.error('main', message, stack)` 记录日志
  - [ ] SubTask 8.3: 调用 `dialog.showErrorBox('应用异常', '应用遇到错误,请重启。最近的错误已记录到日志。')`
  - [ ] SubTask 8.4: 应用不自动退出(除非数据库损坏,后续阶段处理)
  - **验证**:手动抛出未捕获异常后,日志文件记录 ERROR,弹出中文提示框,应用仍运行

- [x] Task 9: 添加 TypeScript 类型声明
  - [ ] SubTask 9.1: 创建 `electron-main/types/index.ts`,定义 `ApiConfig` / `ProjectSettings` / `LogEntry` 等主进程类型
  - [ ] SubTask 9.2: 在 `src/types/` 下创建 `electron.d.ts`,声明 `Window.silly` 接口
  - [ ] SubTask 9.3: 更新 `tsconfig.json`,将 `electron-main/` 加入 include,确保 `vue-tsc` 构建通过
  - **验证**:`npm run build` 通过,无 TypeScript 错误

- [x] Task 10: 阶段 0 集成验收
  - [x] SubTask 10.1: 执行 `npm run dev`,确认 Electron 窗口启动、Vue UI 加载
  - [x] SubTask 10.2: 检查 `userData/` 下 `logs/` 和 `database.db` 是否创建
  - [x] SubTask 10.3: 用 SQLite 工具检查 `database.db` 是否包含 12 张表 + 11 个索引 + 1 个视图
  - [x] SubTask 10.4: 在渲染进程控制台执行 `window.silly.settings.get('apiConfig')`,确认返回默认值
  - [x] SubTask 10.5: 在渲染进程控制台执行 `window.silly.app.getVersion()`,确认返回版本号
  - [x] SubTask 10.6: 确认渲染进程无法访问 `require` / `process`(`typeof require` 应为 `'undefined'`)
  - [x] SubTask 10.7: 执行 `npm run build`,确认 `dist/` 和 `dist-electron/` 生成,无错误
  - **验证**:全部 SubTask 通过,阶段 0 验收完成

# Task Dependencies

- Task 1 须先完成(依赖与 vite 配置)
- Task 2 依赖 Task 1(main.ts 需要 vite-plugin-electron 编译)
- Task 3(Logger)无依赖,可与 Task 4/5/6 并行
- Task 4(DatabaseService)无依赖,可与 Task 3/5/6 并行
- Task 5(迁移脚本)依赖 Task 4(需要 DatabaseService 执行 SQL)
- Task 6(ConfigStore)无依赖,可与 Task 3/4/5 并行
- Task 7(preload)依赖 Task 2/3/4/6(需要主进程服务就绪)
- Task 8(异常捕获)依赖 Task 2/3(需要 Logger)
- Task 9(类型声明)依赖 Task 7(需要 preload API 定义)
- Task 10(验收)依赖 Task 1-9 全部完成
