// scripts/generate-arch-summary.ts
// 使用 ts-morph 扫描 src 和 electron-main 的 TS 源文件,提取符号信息生成架构索引
// 输出: architecture-summary.json (紧凑 JSON, 3 字符键名)

import { Project, ScriptTarget, ModuleKind, SyntaxKind } from 'ts-morph';
import * as fs from 'fs';
import * as path from 'path';

const ROOT = process.cwd();
const OUTPUT_PATH = path.join(ROOT, 'architecture-summary.json');

// 初始化 ts-morph Project
// 项目根 tsconfig.json 为 references 模式(无 files/include),直接加载会拿不到源文件,
// 因此跳过 tsConfigFilePath,改用 compilerOptions + 手动 glob 添加源文件
const project = new Project({
  compilerOptions: {
    target: ScriptTarget.ESNext,
    module: ModuleKind.ESNext
  }
});

project.addSourceFilesAtPaths([
  'src/**/*.ts',
  'electron-main/**/*.ts'
]);

// 全局类型去重表:同名类型只保留第一个
const typesMap = new Map<string, { f: string; l: number; pr: Record<string, string> }>();
const filesMap: Record<string, any> = {};

// 转为相对项目根的正斜杠路径
function toRelPath(absPath: string): string {
  return path.relative(ROOT, absPath).replace(/\\/g, '/');
}

// 用带 g 标志的正则提取全部匹配的第一捕获组
function extractAll(text: string, re: RegExp): string[] {
  const out: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    out.push(m[1]);
  }
  return out;
}

// ts-morph 的 getType().getText() 对跨文件类型会输出 import("绝对路径").Xxx,
// 这里把绝对根路径去掉,使类型文本相对项目根、可移植(对齐路径规范)
const ROOT_FWD = ROOT.replace(/\\/g, '/');
function cleanType(text: string): string {
  if (text.indexOf(ROOT_FWD) === -1) return text;
  return text.split(ROOT_FWD + '/').join('');
}

for (const sourceFile of project.getSourceFiles()) {
  const rel = toRelPath(sourceFile.getFilePath());
  // 跳过 node_modules / dist 等无关目录
  if (rel.includes('node_modules') || rel.startsWith('dist')) continue;

  const fn: Record<string, { p: string[]; r: string; l: number }> = {};
  const e: string[] = [];
  const im: string[] = [];
  const ipc: string[] = [];
  const expose: string[] = [];
  const store: string[] = [];

  // 导出函数
  for (const decl of sourceFile.getFunctions()) {
    if (decl.isExported() && decl.getName()) {
      const params = decl.getParameters().map(p => `${p.getName()}:${cleanType(p.getType().getText())}`);
      fn[decl.getName()!] = { p: params, r: cleanType(decl.getReturnType().getText()), l: decl.getStartLineNumber() };
    }
  }

  // 导出箭头函数(VariableStatement 导出 + 初始化为 ArrowFunction)
  for (const vds of sourceFile.getVariableStatements()) {
    if (!vds.isExported()) continue;
    for (const vd of vds.getDeclarations()) {
      const init = vd.getInitializer();
      if (!init) continue;
      const arrow = init.asKind(SyntaxKind.ArrowFunction);
      if (arrow) {
        const params = arrow.getParameters().map(p => `${p.getName()}:${cleanType(p.getType().getText())}`);
        fn[vd.getName()] = { p: params, r: cleanType(arrow.getReturnType().getText()), l: vd.getStartLineNumber() };
      }
    }
  }

  // 导出接口
  for (const iface of sourceFile.getInterfaces()) {
    if (!iface.isExported()) continue;
    const name = iface.getName();
    if (typesMap.has(name)) continue;
    const pr: Record<string, string> = {};
    for (const prop of iface.getProperties()) {
      pr[prop.getName()] = cleanType(prop.getType().getText());
    }
    typesMap.set(name, { f: rel, l: iface.getStartLineNumber(), pr });
  }

  // 导出类型别名(简化处理:把类型文本存入 pr.type)
  for (const ta of sourceFile.getTypeAliases()) {
    if (!ta.isExported()) continue;
    const name = ta.getName();
    if (typesMap.has(name)) continue;
    const typeText = ta.getTypeNode().getText();
    typesMap.set(name, { f: rel, l: ta.getStartLineNumber(), pr: { type: typeText } });
  }

  // import 路径
  for (const imp of sourceFile.getImportDeclarations()) {
    im.push(imp.getModuleSpecifierValue());
  }

  // IPC 通道 / 暴露 / Store(对全文做正则提取)
  const fullText = sourceFile.getFullText();
  ipc.push(...extractAll(fullText, /ipcMain\.handle\(['"]([^'"]+)['"]/g));
  expose.push(...extractAll(fullText, /exposeInMainWorld\(['"]([^'"]+)['"]/g));
  store.push(...extractAll(fullText, /defineStore\(['"]([^'"]+)['"]/g));

  // 导出符号名(Array.from 避免对 Map 迭代器直接 for...of 在低 target 下报 TS2802)
  e.push(...Array.from(sourceFile.getExportedDeclarations().keys()));

  // 跳过空文件(无 fn、无 e、无 im、无 ipc、无 store)
  if (Object.keys(fn).length === 0 && e.length === 0 && im.length === 0 && ipc.length === 0 && store.length === 0) {
    continue;
  }

  // 组装文件条目(只写入非空字段)
  const entry: Record<string, any> = {};
  if (Object.keys(fn).length) entry.fn = fn;
  if (e.length) entry.e = e;
  if (im.length) entry.im = im;
  if (ipc.length) entry.ipc = ipc;
  if (expose.length) entry.expose = expose;
  if (store.length) entry.store = store;
  filesMap[rel] = entry;
}

// 构建 t 字段(用 forEach 避免低 target 下 Object.fromEntries / Map 迭代器问题)
const t: Record<string, any> = {};
typesMap.forEach((v, k) => { t[k] = v; });

const output = {
  v: 1,
  ts: new Date().toISOString(),
  f: filesMap,
  t
};

const json = JSON.stringify(output);
fs.writeFileSync(OUTPUT_PATH, json, 'utf8');

const sizeKB = (Buffer.byteLength(json) / 1024).toFixed(1);
console.log(`Generated architecture-summary.json (${sizeKB} KB, ${Object.keys(filesMap).length} files, ${typesMap.size} types)`);
