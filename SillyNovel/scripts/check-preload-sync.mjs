#!/usr/bin/env node
// preload 同步校验: 比对 preload.ts 与 preload.cjs 暴露的方法名集合
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, '..')
const tsPath = join(root, 'electron-main', 'preload.ts')
const cjsPath = join(root, 'electron-main', 'preload.cjs')

// 提取 api 对象中所有暴露的方法路径 (如 "db.character.list", "settings.get", "onWorldbookTriggered")
// 通过缩进栈追踪命名空间嵌套，通过括号深度跳过多行参数中的类型标注行
function extractMethods(content) {
  const lines = content.split(/\r?\n/)
  const stack = []
  const methods = new Set()
  let parenDepth = 0

  for (const rawLine of lines) {
    let line = rawLine
    const commentIdx = line.indexOf('//')
    if (commentIdx >= 0) line = line.slice(0, commentIdx)
    const trimmed = line.trim()
    if (trimmed === '') continue

    const indent = line.match(/^(\s*)/)[1].length
    const opens = (line.match(/\(/g) || []).length
    const closes = (line.match(/\)/g) || []).length
    const wasInsideParens = parenDepth > 0
    parenDepth = parenDepth + opens - closes

    // 特殊处理: 展开三元 ? { name: ( — 即使在括号内也提取
    let m = trimmed.match(/^\?\s*\{\s*(\w+):\s*(?:async\s*)?\(/)
    if (m) {
      const path = [...stack.map(s => s.name), m[1]].join('.')
      methods.add(path)
      continue
    }

    // 在多行参数列表内部时跳过，避免类型标注行 (如 "onChunk: (chunk: string) => void") 被误判
    if (wasInsideParens) continue

    // 按缩进出栈
    while (stack.length > 0 && stack[stack.length - 1].indent >= indent) {
      stack.pop()
    }

    // 命名空间: name: {
    m = trimmed.match(/^(\w+):\s*\{/)
    if (m) {
      stack.push({ indent, name: m[1] })
      continue
    }

    // 方法: name: ( | name: async ( | name: function
    m = trimmed.match(/^(\w+):\s*(?:async\s*)?(?:function|\()/)
    if (m) {
      const path = [...stack.map(s => s.name), m[1]].join('.')
      methods.add(path)
      continue
    }
  }

  return methods
}

const tsMethods = extractMethods(readFileSync(tsPath, 'utf-8'))
const cjsMethods = extractMethods(readFileSync(cjsPath, 'utf-8'))

const missingInCjs = [...tsMethods].filter(m => !cjsMethods.has(m)).sort()
const missingInTs = [...cjsMethods].filter(m => !tsMethods.has(m)).sort()

if (missingInCjs.length === 0 && missingInTs.length === 0) {
  console.log('preload 同步校验通过')
  process.exit(0)
}

for (const m of missingInCjs) console.log(`preload.cjs 缺少方法: ${m}`)
for (const m of missingInTs) console.log(`preload.ts 缺少方法: ${m}`)
process.exit(1)
